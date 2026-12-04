#!/usr/bin/env node
/**
 * Dash sweeper for the Imperal panel.
 *
 * Replaces em dashes (U+2014) and en dashes (U+2013) in PROSE with the
 * punctuation the sentence actually needs. A dash is sometimes content and
 * sometimes syntax, so a blind global replace is wrong. Cases kept intact:
 *   - a lone dash used as an EMPTY-VALUE placeholder in the UI: typography,
 *     not prose;
 *   - dashes inside regexes, character classes and code samples;
 *   - numeric ranges, where a hyphen is right and a comma is nonsense.
 *
 * Replacement logic mirrors how a sentence reads:
 *   "a - B"   -> "a: B"   (dash introduces an explanation)
 *   "a - b"   -> "a, b"   (dash is a parenthetical pause)
 *   "5 - 10"  -> "5-10"   (numeric range)
 * Title-ish lines take a colon, or a pipe before the product name, because a
 * comma would turn a title into a list.
 *
 * Usage: node scripts/no-dashes.mjs --check | --write [dir...]
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const EM = "\u2014";
const EN = "\u2013";
const EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs"]);
const SKIP = new Set([
  "node_modules", ".next", ".git", "dist", "build", "coverage",
  "_backups", "backups", "backup", ".turbo",
]);

const mode = process.argv.includes("--write") ? "write" : "check";
const roots = process.argv.filter((a) => !a.startsWith("--")).slice(2);

function walk(dir, out = []) {
  let entries;
  try { entries = readdirSync(dir); } catch { return out; }
  for (const name of entries) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, out);
    else if (EXTS.has(p.slice(p.lastIndexOf(".")))) out.push(p);
  }
  return out;
}

/** A dash that IS the whole value: an empty-state glyph, keep as is. */
function isPlaceholderLine(line) {
  return (
    /(>\s*[\u2014\u2013]\s*<)/.test(line) ||
    /(["'`])\s*[\u2014\u2013]\s*\1/.test(line)
  );
}

/** Regex / character-class context: the dash is syntax, keep as is. */
function isRegexLine(line) {
  return /new RegExp\(|\/\^|\[\^|\\u2014/.test(line);
}

function isTitleLine(line) {
  return /(^|[^A-Za-z])(title|label|heading|header|subtitle|placeholder)\s*[:=]/i.test(line);
}

function fixTitle(text) {
  let s = text;
  s = s.replace(/\s+[\u2014\u2013]\s+(?=(Imperal|Webbee|imperal\.io))/g, " | ");
  s = s.replace(/\s+[\u2014\u2013]\s+/g, ": ");
  return s;
}

function fixProse(text) {
  let s = text;
  s = s.replace(/(\d)\s*[\u2014\u2013]\s*(\d)/g, "$1-$2");
  s = s.replace(/\s+[\u2014\u2013]\s+(?=[A-ZА-ЯЁ])/g, ": ");
  s = s.replace(/\s+[\u2014\u2013]\s+/g, ", ");
  s = s.replace(/(\w)[\u2014\u2013](\w)/g, "$1, $2");
  s = s.replace(/^(\s*)[\u2014\u2013]\s+/gm, "$1");
  s = s.replace(/\s+[\u2014\u2013]\s*$/gm, "");
  return s;
}

let filesTouched = 0;
let linesChanged = 0;
const report = [];

for (const root of roots.length ? roots : ["src"]) {
  for (const file of walk(root)) {
    const orig = readFileSync(file, "utf8");
    if (!orig.includes(EM) && !orig.includes(EN)) continue;

    let changed = 0;
    const next = orig
      .split("\n")
      .map((line) => {
        if (!line.includes(EM) && !line.includes(EN)) return line;
        if (isPlaceholderLine(line) || isRegexLine(line)) return line;
        const fixed = isTitleLine(line) ? fixTitle(line) : fixProse(line);
        if (fixed !== line) changed++;
        return fixed;
      })
      .join("\n");

    if (!changed) continue;
    filesTouched++;
    linesChanged += changed;
    report.push(`${String(changed).padStart(4)}  ${file}`);
    if (mode === "write") writeFileSync(file, next, "utf8");
  }
}

report.sort((a, b) => parseInt(b) - parseInt(a));
console.log(report.slice(0, 15).join("\n"));
if (report.length > 15) console.log(`  ... and ${report.length - 15} more files`);
console.log(
  `\n${mode === "write" ? "rewrote" : "would rewrite"} ${linesChanged} line(s) in ${filesTouched} file(s)`
);
if (mode === "check" && linesChanged) process.exitCode = 1;
