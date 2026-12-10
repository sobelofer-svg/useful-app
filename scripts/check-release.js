#!/usr/bin/env node
/* global __dirname */
/**
 * Release check: fails if a placeholder example.com URL is still in the app's source or config.
 * Run with `npm run check:release` before building for the stores. Not part of CI yet.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TARGETS = ['src', 'app.json', 'eas.json'];
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.json']);
const PLACEHOLDER =
  /https?:\/\/(?:[\w-]+\.)*example\.(?:com|org|net)\b[^\s'"`)]*|\bcom\.placeholder\.[\w.]+/gi;

function* walk(target) {
  if (!fs.existsSync(target)) return;
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    yield target;
    return;
  }
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
    yield* walk(path.join(target, entry.name));
  }
}

/** Returns `{ file, line, url }` for every placeholder URL found under `root`. */
function findPlaceholders(root = ROOT, targets = TARGETS) {
  const found = [];
  for (const t of targets) {
    for (const file of walk(path.join(root, t))) {
      if (!EXTENSIONS.has(path.extname(file))) continue;
      fs.readFileSync(file, 'utf8')
        .split('\n')
        .forEach((text, i) => {
          for (const m of text.matchAll(PLACEHOLDER)) {
            found.push({ file: path.relative(root, file), line: i + 1, url: m[0] });
          }
        });
    }
  }
  return found;
}

module.exports = { findPlaceholders };

if (require.main === module) {
  const found = findPlaceholders();
  if (found.length > 0) {
    console.error(
      'Release check failed: placeholder values (example.com URLs or com.placeholder ids) are still present:',
    );
    for (const f of found) console.error(`  ${f.file}:${f.line}  ${f.url}`);
    console.error(
      'Replace them with the real published URLs and the real bundle id (see docs/SETUP.md).',
    );
    process.exit(1);
  }
  console.log('Release check passed: no placeholder URLs or ids found.');
}
