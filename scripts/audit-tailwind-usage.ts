/**
 * Tailwind hardcoded-colour-class audit.
 * Walks src/**\/*.{ts,tsx}, reports every hardcoded colour class with
 * surrounding context; classifies each match into clusters A/B/C/D.
 *
 * Usage:
 *   npx tsx scripts/audit-tailwind-usage.ts > docs/audit/tailwind-audit.json
 *
 * Output: JSON to stdout; summary MD written to stderr.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');

// Regex covers Tailwind's core colour-scale utilities on every prefix that
// takes a colour: bg, text, border, ring, from, to, via, placeholder,
// accent, decoration, outline, divide, shadow, caret, fill, stroke.
const COLOUR_RE =
  /\b(bg|text|border|ring|from|to|via|placeholder|accent|decoration|outline|divide|shadow|caret|fill|stroke)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}\b/g;

// Tokens that indicate the *role* of the element, used for cluster inference.
const ROLE_HINTS = {
  button:  /button|btn|cta/i,
  input:   /input|textarea|select/i,
  tooltip: /tooltip|popover/i,
  modal:   /modal|dialog|drawer|sheet|slideover/i,
  sidebar: /sidebar|nav|menu/i,
  code:    /code|pre|mono/i,
  card:    /card|panel|surface/i,
  pill:    /pill|badge|chip|tag/i,
};

type Hit = {
  file: string;
  line: number;
  snippet: string;          // 3-line window
  match: string;            // the exact class
  prefix: string;           // bg | text | border | ...
  scale: string;            // gray | blue | ...
  shade: number;            // 50..950
  roleHints: string[];      // inferred from surrounding text
  siblings: string[];       // other classes on the same className attribute
};

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (name.name.startsWith('.') || name.name === 'node_modules') continue;
    // Skip symlinks entirely — both to avoid cycles and because audit
    // should reflect the canonical tree only.
    if (name.isSymbolicLink()) continue;
    const p = join(dir, name.name);
    if (name.isDirectory()) yield* walk(p);
    else if (name.isFile() && /\.(ts|tsx)$/.test(name.name)) yield p;
  }
}

function classifyFile(path: string): Hit[] {
  const text = readFileSync(path, 'utf8');
  const lines = text.split('\n');
  const hits: Hit[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const matches = [...line.matchAll(COLOUR_RE)];
    if (matches.length === 0) continue;

    const snippet = lines.slice(Math.max(0, i - 1), i + 2).join('\n');

    for (const m of matches) {
      const [full, prefix, scale, shade] = [m[0], m[1], m[2], m[0].split('-').pop()!];
      // Class-like tokens on this line. We take a permissive approach — any
      // whitespace-separated token that looks like a Tailwind class (including
      // `hover:`/`focus:`/etc. variants). This captures classes inside `cn()`,
      // `clsx()`, `twMerge()`, template literals and plain className strings.
      // Over-collection is acceptable for audit purposes; the goal is to NEVER
      // miss a sibling that would reclassify a hit into cluster C (hover pair).
      const siblings = line
        .split(/[\s"'`{}(),]+/)
        .filter((t) => /^([a-z]+:)*(bg|text|border|ring|from|to|via|placeholder|accent|decoration|outline|divide|shadow|caret|fill|stroke|p|m|pt|pb|pl|pr|mt|mb|ml|mr|mx|my|w|h|rounded|flex|grid|gap)-/.test(t))
        .filter((t) => t && !t.includes('$'));
      const roleHints = Object.entries(ROLE_HINTS)
        .filter(([, re]) => re.test(snippet) || re.test(path))
        .map(([k]) => k);

      hits.push({
        file: relative(ROOT, path),
        line: i + 1,
        snippet,
        match: full,
        prefix,
        scale,
        shade: parseInt(shade, 10),
        roleHints,
        siblings,
      });
    }
  }
  return hits;
}

function cluster(hit: Hit, allHitsOfSameMatch: Hit[]): 'A' | 'B' | 'C' | 'D' {
  // Cluster D is a reserved slot for future use (e.g. "inside a design-token
  // component") and is currently always empty. Kept in the union so output
  // consumers can stabilise on the shape.
  // C — hover pairs: if siblings contain `hover:{prefix}-{scale}-{near-shade}`.
  const hoverClass = hit.siblings.find(
    (s) => s.startsWith(`hover:${hit.prefix}-${hit.scale}-`) && s !== `hover:${hit.match}`,
  );
  if (hoverClass) return 'C';

  // B — context-dependent: the same exact class used across >= 3 distinct roles.
  const distinctRoles = new Set(allHitsOfSameMatch.flatMap((h) => h.roleHints));
  if (distinctRoles.size >= 3) return 'B';

  // A — clean 1:1: deterministic role or the class appears in only one role context.
  return 'A';
}

function main() {
  const files = [...walk(SRC)];
  const allHits: Hit[] = files.flatMap(classifyFile);

  // Group hits by exact match string so `cluster()` can see across files.
  const grouped = new Map<string, Hit[]>();
  for (const h of allHits) {
    const arr = grouped.get(h.match) ?? [];
    arr.push(h);
    grouped.set(h.match, arr);
  }

  const enriched = allHits.map((h) => ({
    ...h,
    cluster: cluster(h, grouped.get(h.match)!),
  }));

  // By-file summary
  const byFile = new Map<string, number>();
  for (const h of enriched) byFile.set(h.file, (byFile.get(h.file) ?? 0) + 1);
  const filesSorted = [...byFile.entries()].sort((a, b) => b[1] - a[1]);

  // By-match summary
  const byMatch = new Map<string, number>();
  for (const h of enriched) byMatch.set(h.match, (byMatch.get(h.match) ?? 0) + 1);
  const matchesSorted = [...byMatch.entries()].sort((a, b) => b[1] - a[1]).slice(0, 50);

  // D is reserved for future audit dimensions; current classifier never
  // assigns it. See cluster() for the A/B/C logic.
  const byCluster = { A: 0, B: 0, C: 0, D: 0 } as Record<string, number>;
  for (const h of enriched) byCluster[h.cluster]++;

  const out = {
    generated_at: new Date().toISOString(),
    file_count_with_hits: byFile.size,
    total_hits: enriched.length,
    by_cluster: byCluster,
    top_matches: matchesSorted,
    top_files: filesSorted.slice(0, 50),
    hits: enriched,
  };

  console.log(JSON.stringify(out, null, 2));

  // Summary on stderr
  const summary = [
    `# Tailwind Hardcoded-Colour Audit — ${out.generated_at}`,
    ``,
    `- Files with hits: **${out.file_count_with_hits}**`,
    `- Total hits: **${out.total_hits}**`,
    `- Cluster breakdown: A=${byCluster.A}  B=${byCluster.B}  C=${byCluster.C}`,
    ``,
    `## Top 30 matches`,
    ...matchesSorted.slice(0, 30).map(([m, n]) => `- \`${m}\` × ${n}`),
    ``,
    `## Top 30 files (debt concentration)`,
    ...filesSorted.slice(0, 30).map(([f, n]) => `- ${f} — ${n}`),
  ].join('\n');
  console.error(summary);
}

main();
