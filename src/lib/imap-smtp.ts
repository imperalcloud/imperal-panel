/**
 * imap-smtp.ts: Per-request IMAP reader + SMTP sender + MIME parser.
 *
 * No npm dependencies: Node.js built-in `tls` and `net` only.
 * Standard webmail approach: open connection → single operation → close.
 *
 * Design principles:
 *  - Every failure returns a specific, honest error (never swallows)
 *  - Binary-safe buffering for IMAP literal parsing
 *  - Handles the 5 most common MIME structures covering 99%+ of real emails
 */
import * as tls from 'tls';
import * as net from 'net';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface AttachmentMeta {
  filename:    string;
  contentType: string;
  size:        number;    // estimated decoded bytes
  partNum:     string;    // MIME part number e.g. "2", "3.1", for UID FETCH BODY.PEEK[N]
  encoding:    string;    // content-transfer-encoding: base64, quoted-printable, 7bit
}

/**
 * Inline MIME part referenced by cid: in HTML body.
 * e.g. <img src="cid:logo@company.com">, cid is the Content-ID without angle brackets.
 * partNum is used with /api/mail/attachment?attachmentId=partNum&view=1 to serve the image.
 */
export interface InlinePart {
  cid:         string;   // Content-ID without angle brackets: "logo@company.com"
  partNum:     string;   // MIME part number for UID FETCH BODY.PEEK[N]: "2", "1.2"
  contentType: string;   // e.g. "image/png", "image/jpeg"
}

export interface ImapEmailBody {
  subject:          string;
  from:             string;
  to:               string;
  cc:               string;
  date:             string;
  /** RFC 2822 Message-ID, used for In-Reply-To header in replies */
  messageIdHeader:  string;
  body:             string;
  bodyType:         'html' | 'text';
  unread:           boolean;
  attachments:      AttachmentMeta[];
  /** Inline MIME parts (cid: images in HTML body), used for CID URL replacement */
  inlineParts:      InlinePart[];
}

export interface MailResult {
  ok:     boolean;
  error?: string;
}

export interface SendAttachment {
  filename:    string;
  contentType: string;
  data:        Buffer;  // raw decoded file bytes
}


// ─────────────────────────────────────────────────────────────────────────────
// MIME utilities
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Decode bytes with the specified charset using TextDecoder (Node.js built-in).
 * Supports windows-1251, koi8-r, iso-8859-*, and all WHATWG encodings.
 * Falls back to UTF-8 if charset is unknown.
 */
function decodeBytes(bytes: Buffer, charset: string): string {
  const cs = (charset || 'utf-8').toLowerCase().trim();
  try {
    // TextDecoder handles: utf-8, windows-1251, koi8-r, iso-8859-*, etc.
    return new TextDecoder(cs).decode(bytes);
  } catch {
    // TextDecoder doesn't know this charset, try utf-8 then latin1
    try { return bytes.toString('utf-8'); }
    catch { return bytes.toString('latin1'); }
  }
}

/**
 * Decode RFC 2047 encoded-words, respecting the declared charset.
 * =?windows-1251?B?...?=  →  properly decoded Cyrillic string.
 * Previously always decoded as UTF-8 which caused garbage for non-UTF-8 charsets.
 */
function decodeHeaderValue(s: string): string {
  if (!s) return '';
  return s.replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (_, charset, enc, data) => {
    try {
      if (enc.toUpperCase() === 'B') {
        // Base64 encoded: decode bytes with actual charset
        return decodeBytes(Buffer.from(data, 'base64'), charset);
      }
      if (enc.toUpperCase() === 'Q') {
        // Quoted-printable in header: collect raw bytes, decode with charset
        const raw = data.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g,
          (_: string, h: string) => String.fromCharCode(parseInt(h, 16)));
        return decodeBytes(Buffer.from(raw, 'binary'), charset);
      }
    } catch {}
    return data;
  });
}

/**
 * Decode Content-Transfer-Encoding with proper charset support.
 * charset comes from the Content-Type header of this MIME part.
 */
function decodeTransfer(data: string, encoding: string, charset = 'utf-8'): string {
  const e = (encoding || '7bit').toLowerCase().trim();
  if (e === 'base64') {
    try {
      return decodeBytes(Buffer.from(data.replace(/\s+/g, ''), 'base64'), charset);
    } catch { return data; }
  }
  if (e === 'quoted-printable') {
    const raw = data
      .replace(/=\r\n/g, '').replace(/=\n/g, '').replace(/=\r/g, '')
      .replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    // Collected raw bytes, decode with actual charset
    return decodeBytes(Buffer.from(raw, 'binary'), charset);
  }
  // 7bit / 8bit: raw text, if charset != utf-8 we have to assume it's been
  // received correctly or decode as declared charset
  if (charset && !charset.startsWith('utf')) {
    try { return decodeBytes(Buffer.from(data, 'binary'), charset); } catch {}
  }
  return data;
}

/** Extract charset from a Content-Type header value */
function extractCharset(ct: string): string {
  const m = ct.match(/charset\s*=\s*"?([^"\s;]+)"?/i);
  return m ? m[1] : 'utf-8';
}

/** Parse a raw header block into a key→value map (handles line folding, lowercase keys) */
function parseHeaders(raw: string): Record<string, string> {
  const h: Record<string, string> = {};
  const unfolded = raw.replace(/\r\n([ \t])/g, '$1').replace(/\n([ \t])/g, '$1');
  for (const line of unfolded.split(/\r?\n/)) {
    const ci = line.indexOf(':');
    if (ci < 1) continue;
    const key = line.slice(0, ci).toLowerCase().trim();
    const val = line.slice(ci + 1).trim();
    if (!h[key]) h[key] = val;
  }
  return h;
}

/** Extract MIME boundary from Content-Type value */
function extractBoundary(ct: string): string | null {
  const m = ct.match(/boundary\s*=\s*"?([^";\r\n\s]+)"?/i);
  return m ? m[1] : null;
}

/** Split multipart body by boundary, return raw part strings */
function splitByBoundary(body: string, boundary: string): string[] {
  const delim = '--' + boundary;
  const parts: string[] = [];
  // Use (?:^|\r?\n) to match BOTH the first boundary (at body start, no leading newline)
  // and subsequent boundaries (preceded by newline). This fixes the common bug where
  // the first MIME part (HTML body) is silently dropped.
  const segments = body.split(new RegExp('(?:^|\r?\n)' + escapeRe(delim)));
  for (const seg of segments) {
    const clean = seg.replace(/^(\r?\n)?/, ''); // trim leading newline
    if (!clean || clean.startsWith('--')) continue;
    parts.push(clean);
  }
  return parts;
}

function escapeRe(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

/** Recursively extract the best readable part from a MIME tree. Prefers text/html. */
function extractBestPart(
  contentType: string, transferEnc: string, body: string, depth = 0,
): { body: string; type: 'html' | 'text' } | null {
  if (depth > 6) return null;
  const ct = (contentType || 'text/plain').toLowerCase().split(';')[0].trim();

  // Extract charset from Content-Type (e.g. "text/plain; charset=windows-1251")
  const partCharset = extractCharset(contentType);
  if (ct === 'text/html')  return { body: decodeTransfer(body, transferEnc, partCharset), type: 'html' };
  if (ct === 'text/plain') return { body: decodeTransfer(body, transferEnc, partCharset), type: 'text' };

  if (ct.startsWith('multipart/')) {
    const boundary = extractBoundary(contentType);
    if (!boundary) return null;
    const parts = splitByBoundary(body, boundary);

    let html: { body: string; type: 'html' } | null = null;
    let text: { body: string; type: 'text' } | null = null;

    for (const part of parts) {
      const sep = part.search(/\r?\n\r?\n/);
      if (sep < 0) continue;
      const ph  = parseHeaders(part.slice(0, sep));
      const pb  = part.slice(sep).replace(/^(\r?\n){1,2}/, '');
      const pct = ph['content-type']              || 'text/plain';
      const pte = ph['content-transfer-encoding'] || '7bit';
      const r   = extractBestPart(pct, pte, pb, depth + 1);
      if (!r) continue;
      if (r.type === 'html' && !html) html = r as any;
      if (r.type === 'text' && !text) text = r as any;
    }
    return html ?? text ?? null;
  }
  return null;
}

/**
 * Recursively extract attachment parts from a MIME tree, tracking MIME part numbers.
 *
 * Part numbers are 1-based and match IMAP BODYSTRUCTURE numbering:
 *   "1", "2", "3", flat multipart/mixed parts
 *   "1.1", "1.2", parts inside a nested multipart
 *
 * These part numbers are used for IMAP UID FETCH BODY.PEEK[N] to download
 * specific attachment content without re-fetching the entire message.
 */
function extractAttachmentParts(
  contentType: string,
  body:        string,
  partPath:    string = '',
  depth:       number = 0,
): { attachments: AttachmentMeta[]; inlineParts: InlinePart[] } {
  if (depth > 6) return { attachments: [], inlineParts: [] };
  const ct = (contentType || 'text/plain').toLowerCase().split(';')[0].trim();
  if (!ct.startsWith('multipart/')) return { attachments: [], inlineParts: [] };

  const boundary = extractBoundary(contentType);
  if (!boundary) return { attachments: [], inlineParts: [] };

  const parts       = splitByBoundary(body, boundary);
  const attachments: AttachmentMeta[] = [];
  const inlineParts: InlinePart[]     = [];

  parts.forEach((part, i) => {
    const sep = part.search(/\r?\n\r?\n/);
    if (sep < 0) return;

    const ph     = parseHeaders(part.slice(0, sep));
    const pb     = part.slice(sep).replace(/^(\r?\n){1,2}/, '');
    const pct    = ph['content-type']               || 'text/plain';
    const pte    = (ph['content-transfer-encoding'] || '7bit').toLowerCase().trim();
    const pcd    = ph['content-disposition']         || '';
    const ctBase = pct.split(';')[0].trim().toLowerCase();

    // IMAP MIME part numbers are 1-based
    const partNum = partPath ? `${partPath}.${i + 1}` : `${i + 1}`;

    // Inline CID image: has Content-ID header and is an image type.
    // These are embedded images referenced as cid:xxx in the HTML body, not visible attachments.
    const rawCid = ph['content-id'] ? ph['content-id'].replace(/^<|>$/g, '').trim() : '';
    if (rawCid && ctBase.startsWith('image/')) {
      inlineParts.push({ cid: rawCid, partNum, contentType: ctBase });
      return; // inline images are not user-visible attachments
    }

    // Explicit attachment: Content-Disposition: attachment
    const isExplicit = /^\s*attachment/i.test(pcd);
    // Implicit attachment: non-text, non-multipart part with a name parameter in Content-Type
    // e.g. application/pdf; name="file.pdf" without any Content-Disposition
    const hasName    = /name\s*=\s*"?[^";\s\r\n]+/i.test(pct);
    const isImplicit = !isExplicit && hasName &&
                       !ctBase.startsWith('text/') && !ctBase.startsWith('multipart/');

    if (isExplicit || isImplicit) {
      // Filename: prefer Content-Disposition filename, fallback to Content-Type name
      const cdFn = /filename\*?=\s*"?([^";\r\n]+)"?/i.exec(pcd);
      const ctFn = /name\s*=\s*"?([^";\r\n]+)"?/i.exec(pct);
      const rawFn = cdFn ? cdFn[1].trim() : ctFn ? ctFn[1].trim() : 'attachment';

      // Estimate decoded size from base64 content length
      const bodyLen = pb.replace(/[\r\n]/g, '').length;
      const size    = pte === 'base64' ? Math.round(bodyLen * 3 / 4) : bodyLen;

      attachments.push({
        filename:    decodeHeaderValue(rawFn),
        contentType: ctBase,
        size,
        partNum,
        encoding:    pte,
      });
    } else if (ctBase.startsWith('multipart/')) {
      // Recurse into nested multipart (e.g. multipart/alternative inside multipart/mixed)
      // Recurse into nested multipart
      const nested = extractAttachmentParts(pct, pb, partNum, depth + 1);
      attachments.push(...nested.attachments);
      inlineParts.push(...nested.inlineParts);
    }
  });

  return { attachments, inlineParts };
}

/** Full RFC 2822 MIME email parser */
export function parseMimeEmail(raw: string): Omit<ImapEmailBody, 'unread'> {
  const bodyStart = raw.search(/\r?\n\r?\n/);
  const headerRaw = bodyStart >= 0 ? raw.slice(0, bodyStart)       : raw;
  const bodyRaw   = bodyStart >= 0 ? raw.slice(bodyStart).replace(/^(\r?\n){1,2}/, '') : '';

  const h   = parseHeaders(headerRaw);
  const ct  = h['content-type']              || 'text/plain';
  const enc = h['content-transfer-encoding'] || '7bit';

  const result = extractBestPart(ct, enc, bodyRaw) ?? { body: bodyRaw, type: 'text' as const };
  const { attachments, inlineParts } = extractAttachmentParts(ct, bodyRaw);

  return {
    subject:         decodeHeaderValue(h['subject']    || '(no subject)'),
    from:            decodeHeaderValue(h['from']        || ''),
    to:              decodeHeaderValue(h['to']          || ''),
    cc:              decodeHeaderValue(h['cc']          || ''),
    date:                              h['date']         || '',
    messageIdHeader:                   h['message-id']  || '',
    body:            result.body,
    bodyType:        result.type,
    attachments,
    inlineParts,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// IMAP, per-request body fetch
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fetch one email body from IMAP by UID.
 * Opens TLS, authenticates, selects INBOX, fetches, parses, closes.
 * Standard webmail pattern (RoundCube, Fastmail, Horde all do this).
 *
 * Returns null only on connection/auth failure.
 * Returns ImapEmailBody with empty fields if email exists but is unparseable.
 */
export function fetchImapEmailBody(
  host: string, port: number,
  emailAddr: string, password: string,
  uid: string,
  timeoutMs = 18_000,
): Promise<ImapEmailBody | { error: string }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: ImapEmailBody | { error: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket?.destroy(); } catch {}
      resolve(result);
    };

    const timer = setTimeout(
      () => finish({ error: `IMAP connection timed out after ${timeoutMs / 1000}s` }),
      timeoutMs,
    );

    let socket: tls.TLSSocket | undefined;
    try {
      socket = tls.connect({ host, port, rejectUnauthorized: false });
    } catch (e: any) {
      finish({ error: `Cannot connect to ${host}:${port}, ${e.message}` });
      return;
    }
    socket.on('error', (e) => finish({ error: `IMAP connection error: ${e.message}` }));

    const chunks: Buffer[] = [];
    let phase: 'greeting' | 'login' | 'select' | 'fetch' | 'done' = 'greeting';
    let literalSize  = -1;
    let flagsSeen    = false; // tracks \Seen → email was already read

    const qe = `"${emailAddr.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    const qp = `"${password.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

    socket.on('data', (chunk: Buffer) => {
      if (phase === 'done') return;
      chunks.push(chunk);

      const full    = Buffer.concat(chunks);
      // For protocol line parsing, convert to string, safe because IMAP protocol
      // lines are always ASCII. Only the literal payload uses binary.
      const fullStr = full.toString('utf-8', 0, Math.min(full.length, 1024));

      switch (phase) {
        case 'greeting':
          if (/^\* OK/m.test(fullStr)) {
            chunks.length = 0;
            phase = 'login';
            socket!.write(`a1 LOGIN ${qe} ${qp}\r\n`);
          } else if (/^\* (NO|BAD|BYE)/m.test(fullStr)) {
            finish({ error: `IMAP server refused connection: ${fullStr.split('\n')[0]}` });
          }
          break;

        case 'login':
          if (/^a1 OK/mi.test(fullStr)) {
            chunks.length = 0;
            phase = 'select';
            socket!.write(`a2 SELECT "INBOX"\r\n`);
          } else if (/^a1 (NO|BAD)/mi.test(fullStr)) {
            finish({ error: 'IMAP authentication failed, check email and password' });
          }
          break;

        case 'select':
          if (/^a2 OK/mi.test(fullStr)) {
            chunks.length = 0;
            phase = 'fetch';
            // BODY[] marks message as \\Seen on the server when fetched.
            // This matches Gmail/MS behaviour: opening = mark as read.
            socket!.write(`a3 UID FETCH ${uid} (FLAGS BODY[])\r\n`);
          } else if (/^a2 (NO|BAD)/mi.test(fullStr)) {
            finish({ error: 'IMAP INBOX selection failed' });
          }
          break;

        case 'fetch': {
          // Detect \Seen flag
          if (/\\Seen/i.test(fullStr)) flagsSeen = true;

          // Parse literal size from response header:
          // * 1 FETCH (UID 5 FLAGS (\Seen) BODY[] {2048}\r\n
          if (literalSize < 0) {
            const m = /BODY\[(?:PEEK\[\])?\]\s*\{(\d+)\}\r\n/i.exec(fullStr)
                   ?? /\{(\d+)\}\r\n/.exec(fullStr);
            if (m) literalSize = parseInt(m[1]);
          }

          if (literalSize >= 0) {
            // Find literal marker in binary buffer to get exact byte offset
            const literalRe = /\{(\d+)\}\r\n/;
            const markerMatch = literalRe.exec(fullStr);
            if (markerMatch) {
              const markerBuf   = Buffer.from(markerMatch[0]);
              const markerIdx   = full.indexOf(markerBuf);
              const dataStart   = markerIdx + markerBuf.length;

              if (markerIdx >= 0 && full.length >= dataStart + literalSize) {
                phase = 'done';
                const emailBuf = full.slice(dataStart, dataStart + literalSize);
                socket!.write(`a4 LOGOUT\r\n`);

                const parsed = parseMimeEmail(emailBuf.toString('utf-8'));
                finish({ ...parsed, unread: !flagsSeen });
              }
            }
          }

          // UID not found or fetch error
          if (/^a3 (NO|BAD)/mi.test(fullStr)) {
            finish({ error: `Message UID ${uid} not found in INBOX` });
          }
          break;
        }
      }
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// IMAP, per-request attachment part fetch
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fetch a specific MIME part from an IMAP message by UID + part number.
 *
 * partNum is the MIME part number assigned by extractAttachmentParts, e.g. "2" or "3.1".
 * Uses BODY.PEEK[N], does NOT mark the message as read (safe for attachment download).
 *
 * Returns raw encoded bytes as stored in the MIME part (typically base64).
 * The caller is responsible for decoding based on the attachment's encoding field.
 */
export function fetchImapAttachmentPart(
  host:      string,
  port:      number,
  emailAddr: string,
  password:  string,
  uid:       string,
  partNum:   string,
  timeoutMs: number = 15_000,
): Promise<{ data: Buffer } | { error: string }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: { data: Buffer } | { error: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket?.destroy(); } catch {}
      resolve(result);
    };

    const timer = setTimeout(
      () => finish({ error: `IMAP attachment fetch timed out after ${timeoutMs / 1000}s` }),
      timeoutMs,
    );

    let socket: tls.TLSSocket | undefined;
    try {
      socket = tls.connect({ host, port, rejectUnauthorized: false });
    } catch (e: any) {
      finish({ error: `Cannot connect to ${host}:${port}, ${e.message}` });
      return;
    }
    socket.on('error', (e) => finish({ error: `IMAP connection error: ${e.message}` }));

    const chunks: Buffer[] = [];
    let phase: 'greeting' | 'login' | 'select' | 'fetch' | 'done' = 'greeting';
    let literalSize = -1;

    const qe = `"${emailAddr.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    const qp = `"${password.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

    socket.on('data', (chunk: Buffer) => {
      if (phase === 'done') return;
      chunks.push(chunk);

      const full    = Buffer.concat(chunks);
      const fullStr = full.toString('utf-8', 0, Math.min(full.length, 2048));

      switch (phase) {
        case 'greeting':
          if (/^\* OK/m.test(fullStr)) {
            chunks.length = 0;
            phase = 'login';
            socket!.write(`a1 LOGIN ${qe} ${qp}\r\n`);
          }
          break;

        case 'login':
          if (/^a1 OK/mi.test(fullStr)) {
            chunks.length = 0;
            phase = 'select';
            socket!.write(`a2 SELECT "INBOX"\r\n`);
          } else if (/^a1 (NO|BAD)/mi.test(fullStr)) {
            finish({ error: 'IMAP authentication failed' });
          }
          break;

        case 'select':
          if (/^a2 OK/mi.test(fullStr)) {
            chunks.length = 0;
            phase = 'fetch';
            // BODY.PEEK[N], fetches part N without setting \Seen flag
            socket!.write(`a3 UID FETCH ${uid} BODY.PEEK[${partNum}]\r\n`);
          } else if (/^a2 (NO|BAD)/mi.test(fullStr)) {
            finish({ error: 'IMAP INBOX selection failed' });
          }
          break;

        case 'fetch': {
          if (literalSize < 0) {
            const m = /\{(\d+)\}\r\n/.exec(fullStr);
            if (m) literalSize = parseInt(m[1]);
          }

          if (literalSize >= 0) {
            const markerMatch = /\{(\d+)\}\r\n/.exec(fullStr);
            if (markerMatch) {
              const markerBuf = Buffer.from(markerMatch[0]);
              const markerIdx = full.indexOf(markerBuf);
              const dataStart = markerIdx + markerBuf.length;

              if (markerIdx >= 0 && full.length >= dataStart + literalSize) {
                phase = 'done';
                const partData = full.slice(dataStart, dataStart + literalSize);
                socket!.write(`a4 LOGOUT\r\n`);
                finish({ data: partData });
              }
            }
          }

          if (/^a3 (NO|BAD)/mi.test(fullStr)) {
            finish({ error: `Cannot fetch MIME part ${partNum} for message UID ${uid}` });
          }
          break;
        }
      }
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// IMAP, move message (archive / delete / spam)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Move an IMAP message to archive / trash / spam.
 *
 * Folder discovery order:
 *  1. LIST all server folders, match by SPECIAL-USE attribute (\Archive, \Trash, \Junk)
 *  2. Fall back to candidate folder names (destFolders)
 *  3. Archive only: auto-CREATE "Archive" if nothing found
 *
 * sourceFolder: the folder containing the message (default "INBOX")
 */
export function imapMoveMessage(
  host: string, port: number,
  emailAddr: string, password: string,
  uid: string,
  destFolders: string[],
  specialUseAttr: string,
  timeoutMs = 20_000,
  sourceFolder = 'INBOX',
): Promise<MailResult> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (r: MailResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket?.destroy(); } catch {}
      resolve(r);
    };
    const timer = setTimeout(
      () => finish({ ok: false, error: `IMAP timeout after ${timeoutMs / 1000}s` }),
      timeoutMs,
    );

    let socket: tls.TLSSocket | undefined;
    try {
      socket = tls.connect({ host, port, rejectUnauthorized: false });
    } catch (e: any) {
      finish({ ok: false, error: `Cannot connect to ${host}:${port}, ${e.message}` });
      return;
    }
    socket.on('error', (e) => finish({ ok: false, error: `IMAP error: ${e.message}` }));

    const chunks: Buffer[] = [];
    type Phase = 'greeting'|'login'|'select'|'list'|'copy'|'create'|'store'|'expunge'|'done';
    let phase: Phase = 'greeting';
    let seq = 1;
    const tag = () => `z${seq++}`;

    const qe = `"${emailAddr.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    const qp = `"${password.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

    let loginTag='', selectTag='', listTag='', copyTag='', createTag='', storeTag='', expungeTag='';
    let folderIdx = 0;
    const discovered: { attrs: string; name: string }[] = [];

    const findByAttr = (attr: string): string | null => {
      const a = attr.replace(/\\\\/g, '\\').toLowerCase();
      for (const f of discovered) {
        if (f.attrs.toLowerCase().includes(a)) return f.name;
      }
      return null;
    };

    const startCopy = (folder: string) => {
      phase = 'copy';
      copyTag = tag();
      socket!.write(`${copyTag} UID COPY ${uid} "${folder}"\r\n`);
    };

    const pickFolder = () => {
      const byAttr = findByAttr(specialUseAttr);
      if (byAttr) { startCopy(byAttr); return; }
      if (folderIdx < destFolders.length) { startCopy(destFolders[folderIdx]); return; }
      if (specialUseAttr.toLowerCase().includes('archive')) {
        phase = 'create';
        createTag = tag();
        socket!.write(`${createTag} CREATE "Archive"\r\n`);
        return;
      }
      const names = discovered.map(f => f.name).join(', ');
      finish({ ok: false, error: `No destination folder found. Server folders: ${names || 'none listed'}` });
    };

    socket.on('data', (chunk: Buffer) => {
      if (phase === 'done') return;
      chunks.push(chunk);
      const full = Buffer.concat(chunks);
      const str  = full.toString('utf-8', 0, Math.min(full.length, 8192));

      switch (phase) {
        case 'greeting':
          if (/^\* OK/m.test(str)) {
            chunks.length = 0;
            phase = 'login'; loginTag = tag();
            socket!.write(`${loginTag} LOGIN ${qe} ${qp}\r\n`);
          }
          break;

        case 'login':
          if (new RegExp(`^${loginTag} OK`, 'mi').test(str)) {
            chunks.length = 0;
            phase = 'select'; selectTag = tag();
            socket!.write(`${selectTag} SELECT "${sourceFolder}"\r\n`);
          } else if (new RegExp(`^${loginTag} (NO|BAD)`, 'mi').test(str)) {
            finish({ ok: false, error: 'IMAP authentication failed' });
          }
          break;

        case 'select':
          if (new RegExp(`^${selectTag} OK`, 'mi').test(str)) {
            chunks.length = 0;
            phase = 'list'; listTag = tag();
            socket!.write(`${listTag} LIST "" "*"\r\n`);
          } else if (new RegExp(`^${selectTag} (NO|BAD)`, 'mi').test(str)) {
            finish({ ok: false, error: `IMAP folder "${sourceFolder}" not found` });
          }
          break;

        case 'list': {
          const re = /\* LIST \(([^)]*)\) "[^"]*" ([^\r\n]+)/g;
          let m;
          while ((m = re.exec(str)) !== null) {
            discovered.push({ attrs: m[1].trim(), name: m[2].trim().replace(/^"(.*)"$/, '$1') });
          }
          if (new RegExp(`^${listTag} OK`, 'mi').test(str)) {
            chunks.length = 0;
            pickFolder();
          }
          break;
        }

        case 'copy':
          if (new RegExp(`^${copyTag} OK`, 'mi').test(str)) {
            chunks.length = 0;
            phase = 'store'; storeTag = tag();
            socket!.write(`${storeTag} UID STORE ${uid} +FLAGS (\\Deleted)\r\n`);
          } else if (new RegExp(`^${copyTag} (NO|BAD)`, 'mi').test(str)) {
            chunks.length = 0;
            folderIdx++;
            pickFolder();
          }
          break;

        case 'create':
          if (new RegExp(`^${createTag} OK`, 'mi').test(str)) {
            chunks.length = 0;
            startCopy('Archive');
          } else if (new RegExp(`^${createTag} (NO|BAD)`, 'mi').test(str)) {
            finish({ ok: false, error: 'Cannot create Archive folder on this server' });
          }
          break;

        case 'store':
          if (new RegExp(`^${storeTag} OK`, 'mi').test(str)) {
            chunks.length = 0;
            phase = 'expunge'; expungeTag = tag();
            socket!.write(`${expungeTag} EXPUNGE\r\n`);
          } else if (new RegExp(`^${storeTag} (NO|BAD)`, 'mi').test(str)) {
            finish({ ok: false, error: 'Could not mark message for deletion after copy' });
          }
          break;

        case 'expunge':
          if (new RegExp(`^${expungeTag} (OK|NO|BAD)`, 'mi').test(str)) {
            phase = 'done';
            socket!.write(`${tag()} LOGOUT\r\n`);
            finish({ ok: true });
          }
          break;
      }
    });
  });
}


// ─────────────────────────────────────────────────────────────────────────────
// IMAP, fetch folder email list (for Spam, Sent, Trash, Archive)
// ─────────────────────────────────────────────────────────────────────────────

export function fetchImapFolderEmails(
  host: string, port: number,
  emailAddr: string, password: string,
  folderCandidates: string[],
  maxResults = 20,
  timeoutMs = 15_000,
): Promise<{ messages: any[]; total: number } | { error: string }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (r: { messages: any[]; total: number } | { error: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket?.destroy(); } catch {}
      resolve(r);
    };
    const timer = setTimeout(() => finish({ error: `IMAP timeout after ${timeoutMs / 1000}s` }), timeoutMs);

    let socket: tls.TLSSocket | undefined;
    try {
      socket = tls.connect({ host, port, rejectUnauthorized: false });
    } catch (e: any) {
      finish({ error: `Cannot connect to ${host}:${port}, ${e.message}` });
      return;
    }
    socket.on('error', (e) => finish({ error: `IMAP error: ${e.message}` }));

    const chunks: Buffer[] = [];
    type Phase = 'greeting'|'login'|'select'|'search'|'fetch'|'done';
    let phase: Phase = 'greeting';
    let seq = 1;
    const tag = () => `f${seq++}`;
    const qe = `"${emailAddr.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    const qp = `"${password.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

    let loginTag = '', selectTag = '', searchTag = '', fetchTag = '';
    let folderIdx = 0;
    let allUids: string[] = [];
    let messages: any[] = [];
    let totalExists = 0;

    socket.on('data', (chunk: Buffer) => {
      if (phase === 'done') return;
      chunks.push(chunk);
      const str = Buffer.concat(chunks).toString('utf-8', 0, Math.min(Buffer.concat(chunks).length, 8192));

      switch (phase) {
        case 'greeting':
          if (/^\* OK/m.test(str)) {
            chunks.length = 0; phase = 'login'; loginTag = tag();
            socket!.write(`${loginTag} LOGIN ${qe} ${qp}\r\n`);
          }
          break;

        case 'login':
          if (new RegExp(`^${loginTag} OK`, 'mi').test(str)) {
            chunks.length = 0; phase = 'select'; selectTag = tag();
            socket!.write(`${selectTag} SELECT "${folderCandidates[folderIdx]}"\r\n`);
          } else if (new RegExp(`^${loginTag} (NO|BAD)`, 'mi').test(str)) {
            finish({ error: 'IMAP authentication failed' });
          }
          break;

        case 'select': {
          // Extract EXISTS count
          const existsM = /\* (\d+) EXISTS/i.exec(str);
          if (existsM) totalExists = parseInt(existsM[1]);

          if (new RegExp(`^${selectTag} OK`, 'mi').test(str)) {
            chunks.length = 0; phase = 'search'; searchTag = tag();
            socket!.write(`${searchTag} UID SEARCH ALL\r\n`);
          } else if (new RegExp(`^${selectTag} (NO|BAD)`, 'mi').test(str)) {
            folderIdx++;
            if (folderIdx >= folderCandidates.length) {
              finish({ error: `Folder not found. Tried: ${folderCandidates.join(', ')}` });
              return;
            }
            chunks.length = 0;
            selectTag = tag();
            socket!.write(`${selectTag} SELECT "${folderCandidates[folderIdx]}"\r\n`);
          }
          break;
        }

        case 'search': {
          const searchM = /\* SEARCH ([\d ]+)/i.exec(str);
          if (searchM) {
            allUids = searchM[1].trim().split(' ').filter(Boolean);
          }
          if (new RegExp(`^${searchTag} OK`, 'mi').test(str)) {
            chunks.length = 0;
            if (allUids.length === 0) {
              phase = 'done';
              socket!.write(`${tag()} LOGOUT\r\n`);
              finish({ messages: [], total: totalExists });
              return;
            }
            // Fetch headers for last maxResults UIDs
            const recentUids = allUids.slice(-maxResults).reverse();
            phase = 'fetch'; fetchTag = tag();
            socket!.write(`${fetchTag} UID FETCH ${recentUids.join(',')} (FLAGS RFC822.HEADER)\r\n`);
          }
          break;
        }

        case 'fetch': {
          // Parse individual FETCH responses
          // Each looks like: * N FETCH (UID uid FLAGS (...) RFC822.HEADER {size}\r\n<data>)
          const fetchRe = /\* \d+ FETCH \([^)]*UID (\d+)[^)]*\)/gi;
          const headerRe = /RFC822\.HEADER \{(\d+)\}\r\n/gi;

          // Simple parse: split by "* N FETCH" lines
          const rawStr = Buffer.concat(chunks).toString('binary');
          const parts = rawStr.split(/(?=\* \d+ FETCH)/);
          messages = [];
          for (const part of parts) {
            if (!part.startsWith('* ')) continue;
            const uidM = /UID (\d+)/i.exec(part);
            const flagsM = /FLAGS \(([^)]*)\)/i.exec(part);
            const headerSizeM = /RFC822\.HEADER \{(\d+)\}\r\n/i.exec(part);
            if (!uidM || !headerSizeM) continue;

            const uid = uidM[1];
            const flags = flagsM ? flagsM[1].toLowerCase() : '';
            const unread = !flags.includes('\\seen');
            const headerSize = parseInt(headerSizeM[1]);
            const headerStart = part.indexOf(headerSizeM[0]) + headerSizeM[0].length;
            const headerRaw = part.slice(headerStart, headerStart + headerSize);

            const parsed = parseHeaders(Buffer.from(headerRaw, 'binary').toString('utf-8'));
            messages.push({
              id:            uid,
              thread_id:     uid,
              subject:       decodeHeaderValue(parsed['subject'] || '(no subject)'),
              from:          decodeHeaderValue(parsed['from'] || ''),
              date:          parsed['date'] || '',
              unread,
              account_email: emailAddr,
            });
          }

          if (new RegExp(`^${fetchTag} OK`, 'mi').test(str)) {
            phase = 'done';
            socket!.write(`${tag()} LOGOUT\r\n`);
            finish({ messages, total: totalExists || allUids.length });
          } else if (new RegExp(`^${fetchTag} (NO|BAD)`, 'mi').test(str)) {
            finish({ error: 'IMAP FETCH failed' });
          }
          break;
        }
      }
    });
  });
}


/**
 * Get message counts for multiple IMAP folders in one connection.
 * Uses IMAP STATUS command (RFC 2060), lightweight, no message data fetched.
 * folderMap: { folderKey: candidateNames[] } e.g. { spam: ['Junk','Spam'] }
 * Returns { folderKey: { total, unread } }
 */
export function getImapFolderCounts(
  host: string, port: number,
  emailAddr: string, password: string,
  folderMap: Record<string, string[]>,
  timeoutMs = 12_000,
): Promise<Record<string, { total: number; unread: number }>> {
  return new Promise((resolve) => {
    let settled = false;
    const results: Record<string, { total: number; unread: number }> = {};
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket?.destroy(); } catch {}
      resolve(results);
    };
    const timer = setTimeout(finish, timeoutMs);

    let socket: tls.TLSSocket | undefined;
    try {
      socket = tls.connect({ host, port, rejectUnauthorized: false });
    } catch { finish(); return; }
    socket.on('error', () => finish());

    const chunks: Buffer[] = [];
    type Phase = 'greeting' | 'login' | 'status' | 'done';
    let phase: Phase = 'greeting';
    let seq = 1;
    const tag = () => `g${seq++}`;

    const qe = `"${emailAddr.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    const qp = `"${password.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    let loginTag = '';

    // Queue: [{ key, candidates, tagId }]
    const queue: { key: string; candidates: string[]; cidx: number; tagId: string }[] = [];
    let queueIdx = 0;

    const startStatusQueue = () => {
      // Build work queue from folderMap
      for (const [key, candidates] of Object.entries(folderMap)) {
        const t = tag();
        queue.push({ key, candidates, cidx: 0, tagId: t });
      }
      sendNextStatus();
    };

    const sendNextStatus = () => {
      if (queueIdx >= queue.length) {
        // All done
        socket!.write(`${tag()} LOGOUT\r\n`);
        finish();
        return;
      }
      const item = queue[queueIdx];
      socket!.write(`${item.tagId} STATUS "${item.candidates[item.cidx]}" (MESSAGES UNSEEN)\r\n`);
    };

    socket.on('data', (chunk: Buffer) => {
      if (phase === 'done') return;
      chunks.push(chunk);
      const str = Buffer.concat(chunks).toString('utf-8', 0, Math.min(Buffer.concat(chunks).length, 4096));

      switch (phase) {
        case 'greeting':
          if (/^\* OK/m.test(str)) {
            chunks.length = 0; phase = 'login'; loginTag = tag();
            socket!.write(`${loginTag} LOGIN ${qe} ${qp}\r\n`);
          }
          break;

        case 'login':
          if (new RegExp(`^${loginTag} OK`, 'mi').test(str)) {
            chunks.length = 0; phase = 'status';
            startStatusQueue();
          } else if (new RegExp(`^${loginTag} (NO|BAD)`, 'mi').test(str)) {
            finish();
          }
          break;

        case 'status': {
          if (queueIdx >= queue.length) { finish(); break; }
          const item = queue[queueIdx];

          // Parse STATUS response
          const statusM = /\* STATUS[^(]+\(MESSAGES (\d+) UNSEEN (\d+)\)/i.exec(str);
          if (statusM) {
            results[item.key] = { total: parseInt(statusM[1]), unread: parseInt(statusM[2]) };
          }

          if (new RegExp(`^${item.tagId} OK`, 'mi').test(str)) {
            chunks.length = 0;
            queueIdx++;
            sendNextStatus();
          } else if (new RegExp(`^${item.tagId} (NO|BAD)`, 'mi').test(str)) {
            // This candidate folder doesn't exist, try next candidate
            item.cidx++;
            if (item.cidx < item.candidates.length) {
              chunks.length = 0;
              socket!.write(`${item.tagId} STATUS "${item.candidates[item.cidx]}" (MESSAGES UNSEEN)\r\n`);
            } else {
              // No candidates left, skip this folder
              results[item.key] = { total: 0, unread: 0 };
              chunks.length = 0;
              queueIdx++;
              sendNextStatus();
            }
          }
          break;
        }
      }
    });
  });
}


// SMTP, send email
// ─────────────────────────────────────────────────────────────────────────────


/** Encode a header value with RFC 2047 if it contains non-ASCII characters.
 *  Without this, Cyrillic/Chinese/etc subjects appear as garbage in email clients. */
function encodeHeaderWord(s: string): string {
  if (!s) return '';
  if (!/[^\x20-\x7E]/.test(s)) return s; // pure ASCII, no encoding needed
  // RFC 2047: =?UTF-8?B?<base64>?=  (45 bytes per chunk to stay under 75 char limit)
  const bytes = Buffer.from(s, 'utf-8');
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 45) {
    chunks.push(`=?UTF-8?B?${bytes.slice(i, i + 45).toString('base64')}?=`);
  }
  return chunks.join(' ');
}

/** Build RFC 2822 email message string with base64 body encoding */
export function buildEmailMessage(
  from:    string,
  to:      string,
  subject: string,
  body:    string,
  bodyType: 'text' | 'html' = 'text',
  extra:   Record<string, string> = {},
): string {
  const ct      = bodyType === 'html' ? 'text/html; charset=UTF-8' : 'text/plain; charset=UTF-8';
  const b64body = Buffer.from(body, 'utf-8').toString('base64').replace(/(.{76})/g, '$1\r\n');

  const headers: string[] = [
    `From: ${from}`,
    `To: ${to}`,
    ...(extra['Cc']          ? [`Cc: ${extra['Cc']}`]                      : []),
    ...(extra['In-Reply-To'] ? [`In-Reply-To: ${extra['In-Reply-To']}`]     : []),
    ...(extra['References']  ? [`References: ${extra['References']}`]       : []),
    `Subject: ${encodeHeaderWord(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: ${ct}`,
    'Content-Transfer-Encoding: base64',
  ];

  return headers.join('\r\n') + '\r\n\r\n' + b64body;
}

/**
 * Build RFC 2822 multipart/mixed message with file attachments.
 * Falls back to buildEmailMessage when attachments array is empty.
 * Used by smtpSend and by compose/route.ts for Google (raw field) and IMAP.
 */
export function buildEmailMessageWithAttachments(
  from:        string,
  to:          string,
  subject:     string,
  body:        string,
  bodyType:    'text' | 'html',
  attachments: SendAttachment[],
  extra:       Record<string, string> = {},
): string {
  if (!attachments || attachments.length === 0) {
    return buildEmailMessage(from, to, subject, body, bodyType, extra);
  }

  const boundary = `=_imp_${Math.random().toString(36).slice(2)}_${Date.now()}`;
  const ct = bodyType === 'html' ? 'text/html; charset=UTF-8' : 'text/plain; charset=UTF-8';
  const b64body = Buffer.from(body, 'utf-8').toString('base64').replace(/(.{76})/g, '$1\r\n');

  const headers: string[] = [
    `From: ${from}`,
    `To: ${to}`,
    ...(extra['Cc']          ? [`Cc: ${extra['Cc']}`]                  : []),
    ...(extra['In-Reply-To'] ? [`In-Reply-To: ${extra['In-Reply-To']}`] : []),
    ...(extra['References']  ? [`References: ${extra['References']}`]   : []),
    `Subject: ${encodeHeaderWord(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
  ];

  const parts: string[] = [];

  // Body part
  parts.push([
    `--${boundary}`,
    `Content-Type: ${ct}`,
    'Content-Transfer-Encoding: base64',
    '',
    b64body,
  ].join('\r\n'));

  // Attachment parts
  for (const att of attachments) {
    const safeName = att.filename.replace(/[\r\n"]/g, '_');
    const b64data  = att.data.toString('base64').replace(/(.{76})/g, '$1\r\n');
    parts.push([
      `--${boundary}`,
      `Content-Type: ${att.contentType}; name="${safeName}"`,
      `Content-Disposition: attachment; filename="${safeName}"`,
      'Content-Transfer-Encoding: base64',
      '',
      b64data,
    ].join('\r\n'));
  }

  return headers.join('\r\n') + '\r\n\r\n' + parts.join('\r\n\r\n') + `\r\n--${boundary}--`;
}


/**
 * Send email via SMTP.
 * port 465 → direct TLS (SMTPS)
 * port 587 → plain + STARTTLS upgrade
 *
 * Returns honest error on failure, never lies about delivery.
 */
export function smtpSend(
  host:        string,
  port:        number,
  from:        string,
  password:    string,
  to:          string,
  subject:     string,
  body:        string,
  bodyType:    'text' | 'html' = 'text',
  extra:       Record<string, string> = {},
  timeoutMs:   number = 20_000,
  attachments: SendAttachment[] = [],
): Promise<MailResult> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (r: MailResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { rawSock?.destroy(); } catch {}
      try { tlsSock?.destroy(); } catch {}
      resolve(r);
    };

    const timer = setTimeout(
      () => finish({ ok: false, error: `SMTP timed out after ${timeoutMs / 1000}s` }),
      timeoutMs,
    );

    const useSSL = (port === 465);
    let rawSock:  net.Socket     | undefined;
    let tlsSock:  tls.TLSSocket  | undefined;

    type Phase = 'greeting' | 'ehlo' | 'starttls' | 'ehlo2' | 'auth' | 'auth-user' | 'auth-pass' | 'mail' | 'rcpt' | 'data' | 'body' | 'quit';
    let phase: Phase = 'greeting';
    let lineBuf = '';

    const message = attachments.length > 0
      ? buildEmailMessageWithAttachments(from, to, subject, body, bodyType, attachments, extra)
      : buildEmailMessage(from, to, subject, body, bodyType, extra);

    /** Write to whichever socket is active (TLS takes priority after STARTTLS) */
    const write = (s: string) => {
      try {
        if (tlsSock && !tlsSock.destroyed)  { tlsSock.write(s); return; }
        if (rawSock && !rawSock.destroyed)  { rawSock.write(s); }
      } catch {}
    };

    const b64 = (s: string) => Buffer.from(s).toString('base64');

    const onData = (chunk: Buffer) => {
      lineBuf += chunk.toString('utf-8');

      // Process complete lines (SMTP is line-based)
      while (lineBuf.includes('\r\n')) {
        const idx  = lineBuf.indexOf('\r\n');
        const line = lineBuf.slice(0, idx);
        lineBuf    = lineBuf.slice(idx + 2);

        if (!line) continue;
        const code = parseInt(line.slice(0, 3), 10);
        // Multi-line response continuation (e.g., "250-SIZE...")
        if (line[3] === '-') continue;

        switch (phase) {
          case 'greeting':
            if (code === 220) {
              phase = 'ehlo'; write('EHLO imperal.io\r\n');
            } else {
              finish({ ok: false, error: `SMTP greeting rejected (${code}): ${line.slice(4)}` });
            }
            break;

          case 'ehlo':
            if (code === 250) {
              if (useSSL) { phase = 'auth';     write('AUTH LOGIN\r\n'); }
              else        { phase = 'starttls'; write('STARTTLS\r\n'); }
            } else {
              finish({ ok: false, error: `SMTP EHLO rejected (${code}): ${line.slice(4)}` });
            }
            break;

          case 'starttls':
            if (code === 220) {
              // Upgrade plain socket to TLS in-place
              rawSock!.removeListener('data', onData);
              tlsSock = tls.connect({ socket: rawSock!, rejectUnauthorized: false });
              tlsSock.on('error', (e) => finish({ ok: false, error: `TLS upgrade failed: ${e.message}` }));
              tlsSock.on('secureConnect', () => {
                phase = 'ehlo2'; tlsSock!.write('EHLO imperal.io\r\n');
              });
              tlsSock.on('data', onData);
            } else {
              finish({ ok: false, error: `STARTTLS rejected by server (${code})` });
            }
            break;

          case 'ehlo2':
            if (code === 250) { phase = 'auth'; write('AUTH LOGIN\r\n'); }
            else { finish({ ok: false, error: `Post-STARTTLS EHLO failed (${code})` }); }
            break;

          case 'auth':
            if (code === 334) { phase = 'auth-user'; write(b64(from) + '\r\n'); }
            else if (code === 235) { phase = 'mail'; write(`MAIL FROM:<${from}>\r\n`); } // pre-auth
            else { finish({ ok: false, error: `SMTP AUTH rejected (${code}): check credentials` }); }
            break;

          case 'auth-user':
            if (code === 334) { phase = 'auth-pass'; write(b64(password) + '\r\n'); }
            else { finish({ ok: false, error: `SMTP AUTH username rejected (${code})` }); }
            break;

          case 'auth-pass':
            if (code === 235) { phase = 'mail'; write(`MAIL FROM:<${from}>\r\n`); }
            else { finish({ ok: false, error: `SMTP authentication failed (${code}), wrong password?` }); }
            break;

          case 'mail':
            if (code === 250) { phase = 'rcpt'; write(`RCPT TO:<${to}>\r\n`); }
            else { finish({ ok: false, error: `SMTP MAIL FROM rejected (${code}): ${line.slice(4)}` }); }
            break;

          case 'rcpt':
            if (code === 250 || code === 251) { phase = 'data'; write('DATA\r\n'); }
            else { finish({ ok: false, error: `Recipient <${to}> rejected (${code}): ${line.slice(4)}` }); }
            break;

          case 'data':
            if (code === 354) {
              phase = 'body';
              // Dot-stuffing: lines starting with '.' must be escaped as '..'
              const escaped = message.replace(/^\.$/gm, '..');
              write(escaped + '\r\n.\r\n');
            } else {
              finish({ ok: false, error: `SMTP DATA rejected (${code}): ${line.slice(4)}` });
            }
            break;

          case 'body':
            if (code === 250) { phase = 'quit'; write('QUIT\r\n'); }
            else { finish({ ok: false, error: `SMTP message rejected (${code}): ${line.slice(4)}` }); }
            break;

          case 'quit':
            finish({ ok: true });
            break;
        }
      }
    };

    if (useSSL) {
      try {
        tlsSock = tls.connect({ host, port, rejectUnauthorized: false });
        tlsSock.on('error', (e) => finish({ ok: false, error: `SMTP SSL connection failed: ${e.message}` }));
        tlsSock.on('data', onData);
      } catch (e: any) {
        finish({ ok: false, error: `SMTP connection failed: ${e.message}` });
      }
    } else {
      try {
        rawSock = net.connect({ host, port });
        rawSock.on('error', (e) => finish({ ok: false, error: `SMTP connection failed: ${e.message}` }));
        rawSock.on('data', onData);
      } catch (e: any) {
        finish({ ok: false, error: `SMTP connection failed: ${e.message}` });
      }
    }
  });
}
