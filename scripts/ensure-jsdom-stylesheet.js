#!/usr/bin/env node
/**
 * Put jsdom's default-stylesheet.css where the BUNDLED jsdom looks for it.
 *
 * THE BUG (fixed 2026-08-12): every single panel request logged
 *   ENOENT: no such file or directory, open
 *   '<panel-root>/.next/browser/default-stylesheet.css'
 * 184 times per 3000 log lines -- a permanent error flood in pm2's logs.
 *
 * WHY: jsdom (pulled in by isomorphic-dompurify) reads that stylesheet from
 * disk at runtime, resolved relative to its own module directory. webpack
 * rewrites __dirname when it bundles jsdom into .next/server/chunks, so the
 * lookup lands in `.next/browser/` -- a directory Next never creates. The file
 * itself ships fine inside node_modules; only the resolved PATH is wrong.
 *
 * WHY A POSTBUILD HOOK: `.next/` is a build artifact and is gitignored, so a
 * one-off copy survives a pm2 restart but NOT the next `next build` -- the
 * flood would silently come back. npm runs `postbuild` automatically after
 * `npm run build`, so this re-places the file on every build.
 *
 * Idempotent and non-fatal by design: if jsdom is ever removed or moves, the
 * build must NOT break over a stylesheet. It warns and exits 0.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DEST_DIR = path.join(ROOT, ".next", "browser");
const DEST = path.join(DEST_DIR, "default-stylesheet.css");

// Both spellings: the nested copy exists when isomorphic-dompurify pins its own jsdom.
const CANDIDATES = [
  path.join(ROOT, "node_modules", "jsdom", "lib", "jsdom", "browser", "default-stylesheet.css"),
  path.join(ROOT, "node_modules", "isomorphic-dompurify", "node_modules", "jsdom",
            "lib", "jsdom", "browser", "default-stylesheet.css"),
];

const src = CANDIDATES.find((p) => fs.existsSync(p));

if (!src) {
  console.warn("[ensure-jsdom-stylesheet] jsdom stylesheet not found; skipping " +
               "(panel will log ENOENT per request if jsdom is still bundled)");
  process.exit(0);
}

try {
  fs.mkdirSync(DEST_DIR, { recursive: true });
  fs.copyFileSync(src, DEST);
  console.log(`[ensure-jsdom-stylesheet] placed ${path.relative(ROOT, DEST)}`);
} catch (err) {
  console.warn(`[ensure-jsdom-stylesheet] could not place stylesheet: ${err.message}`);
}
process.exit(0);
