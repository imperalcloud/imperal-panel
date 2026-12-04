'use client';
import { useCallback, useRef, useState } from 'react';
import { Paperclip, X, Loader2, CheckCircle2, XCircle, FileText } from 'lucide-react';

/**
 * File Mage front door in the chat composer (2026-07-18).
 *
 * A paperclip next to the mic/send. Files picked here are base64-encoded and
 * handed to the File Reader system app's `receive_files` (the same ingest path
 * as its panel dropzone), so they are stored + indexed in the user's file
 * space. The receive_files result carries each file_id back; on send those
 * ready file_ids ride in the message context (NOT the visible text) so the
 * backend surfaces a clean FACTS block to Webbee and it reads/searches the
 * files, this turn and later.
 *
 * Access: File Reader is an entitlement-gated system app. If the user is not
 * entitled the call fails and we show a friendly upsell instead of a dead
 * button, the gateway is the gate, no per-panel gating logic here.
 *
 * Split into a hook + two views so the composer can place the chips strip
 * ABOVE the input row and the paperclip IN the row while sharing one source
 * of authority (rows keyed by a client id, never duplicated).
 */

const FILE_READER_APP = 'file-reader';
const MAX_MB = 25; // matches the File Reader dropzone cap (backend payload ceiling)

type Status = 'reading' | 'uploading' | 'ready' | 'error';
interface Row { id: string; name: string; size: number; status: Status; error?: string; file_id?: string; }
interface FileEntry { name: string; size: number; mime_type: string; data_base64: string; }
export interface ReadyAttachment { file_id: string; name: string; }

let _seq = 0;
function nextId(): string { _seq += 1; return `att-${Date.now().toString(36)}-${_seq}`; }

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve((r.result as string).split(',')[1] || '');
    r.onerror = () => reject(new Error('read failed'));
    r.readAsDataURL(file);
  });
}

export interface AttachmentsApi {
  rows: Row[];
  notice: string;
  pick: (files: FileList | null) => void;
  remove: (id: string) => void;
  /** Ready (uploaded) attachments to ride with the next message; clears the strip. */
  takeReady: () => ReadyAttachment[];
  hasReady: () => boolean;
}

export function useAttachments(): AttachmentsApi {
  const [rows, setRows] = useState<Row[]>([]);
  const [notice, setNotice] = useState('');
  const rowsRef = useRef<Row[]>([]);
  rowsRef.current = rows;

  const patch = useCallback((id: string, p: Partial<Row>) => {
    setRows(prev => prev.map(r => (r.id === id ? { ...r, ...p } : r)));
  }, []);

  const remove = useCallback((id: string) => {
    setRows(prev => prev.filter(r => r.id !== id));
  }, []);

  const uploadOne = useCallback(async (file: File) => {
    const id = nextId();
    setRows(prev => [...prev, { id, name: file.name, size: file.size, status: 'reading' }]);
    if (file.size > MAX_MB * 1048576) {
      patch(id, { status: 'error', error: `larger than ${MAX_MB} MB` });
      return;
    }
    let data_base64: string;
    try {
      data_base64 = await readAsBase64(file);
      if (!data_base64) throw new Error('empty');
    } catch {
      patch(id, { status: 'error', error: 'could not read file' });
      return;
    }
    patch(id, { status: 'uploading' });
    const entry: FileEntry = { name: file.name, size: file.size, mime_type: file.type, data_base64 };
    try {
      const r = await fetch(`/api/extensions/${FILE_READER_APP}/call`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ function: 'receive_files', params: { files: [entry] } }),
      });
      if (r.status === 402 || r.status === 403 || r.status === 404) {
        patch(id, { status: 'error', error: 'File Reader not on your plan' });
        setNotice('Attaching files needs File Reader, available on paid plans.');
        return;
      }
      if (!r.ok) { patch(id, { status: 'error', error: `upload failed (${r.status})` }); return; }
      const res = await r.json().catch(() => ({}));
      const errText = res?.error || res?.data?.error;
      if (res?.status === 'error' || errText) {
        patch(id, { status: 'error', error: typeof errText === 'string' ? errText : 'upload rejected' });
        return;
      }
      // receive_files returns an SDL EntityList (ReceiveResult) -> data.items[].
      // Each item carries file_id (== id). Be liberal about the exact shape.
      const d: any = res?.data ?? {};
      const items: any[] = Array.isArray(d) ? d
        : (Array.isArray(d.items) ? d.items
        : (Array.isArray(d.received) ? d.received : []));
      const rec = items[0] || {};
      const fid = String(rec.file_id || rec.id || '').trim() || undefined;
      patch(id, { status: 'ready', file_id: fid });
    } catch {
      patch(id, { status: 'error', error: 'network error' });
    }
  }, [patch]);

  const pick = useCallback((files: FileList | null) => {
    setNotice('');
    if (!files) return;
    Array.from(files).forEach(f => { void uploadOne(f); });
  }, [uploadOne]);

  const takeReady = useCallback((): ReadyAttachment[] => {
    const ready = rowsRef.current
      .filter(r => r.status === 'ready')
      .map(r => ({ file_id: r.file_id || '', name: r.name }));
    setRows([]);
    setNotice('');
    return ready;
  }, []);

  const hasReady = useCallback(() => rowsRef.current.some(r => r.status === 'ready'), []);

  return { rows, notice, pick, remove, takeReady, hasReady };
}

export function AttachmentChips({ att }: { att: AttachmentsApi }) {
  if (!att.rows.length && !att.notice) return null;
  return (
    <div className="flex flex-col gap-1 pb-2">
      {att.rows.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Attached files">
          {att.rows.map(r => (
            <li key={r.id}
                className="flex items-center gap-1.5 rounded-lg bg-gray-800/70 border border-gray-700/60 pl-2 pr-1 py-1 text-xs">
              {r.status === 'reading' || r.status === 'uploading'
                ? <Loader2 className="w-3.5 h-3.5 text-blue-400 animate-spin motion-reduce:animate-none shrink-0" />
                : r.status === 'ready'
                  ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0" />
                  : <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />}
              <FileText className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span className="text-gray-200 max-w-[160px] truncate">{r.name}</span>
              <span className="text-gray-500">{fmtSize(r.size)}</span>
              {r.status === 'error' && r.error && (
                <span className="text-red-400 max-w-[180px] truncate" title={r.error}>· {r.error}</span>
              )}
              <button type="button" onClick={() => att.remove(r.id)} aria-label={`Remove ${r.name}`}
                      className="ml-0.5 text-gray-500 hover:text-red-400 rounded p-0.5">
                <X className="w-3 h-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {att.notice && <p className="text-[11px] text-amber-400/90">{att.notice}</p>}
    </div>
  );
}

export function AttachButton({ att }: { att: AttachmentsApi }) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        aria-label="Attach files"
        title="Attach files | Webbee will read them"
        className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-gray-500 hover:text-gray-300 hover:bg-gray-800/70 transition-colors"
      >
        <Paperclip className="w-5 h-5" />
      </button>
      <input
        ref={inputRef} type="file" multiple className="hidden"
        onChange={e => { att.pick(e.target.files); e.currentTarget.value = ''; }}
      />
    </>
  );
}
