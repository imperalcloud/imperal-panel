/**
 * Reads docs/audit/tailwind-audit.json, emits a JSON array of files to
 * exempt from the `no-restricted-syntax` rule, sorted alphabetically.
 * Run after each slice migration to shrink the debt list.
 *
 * Usage: npx tsx scripts/regenerate-exempt-list.ts
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

type Hit = { file: string };
type Audit = { hits: Hit[] };

const AUDIT = join(process.cwd(), "docs/audit/tailwind-audit.json");
const EXEMPT = join(process.cwd(), ".eslintrc.tailwind-exempt.json");

if (!existsSync(AUDIT)) {
  console.error(`Audit not found: ${AUDIT}`);
  process.exit(1);
}
const audit: Audit = JSON.parse(readFileSync(AUDIT, "utf8"));
const files = [...new Set(audit.hits.map((h) => h.file))].sort();

writeFileSync(EXEMPT, JSON.stringify({ files }, null, 2) + "\n");
console.log(`Wrote ${EXEMPT} with ${files.length} entries.`);
