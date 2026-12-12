#!/usr/bin/env node
/* global __dirname */
/**
 * Release check. Fails if:
 *  - a placeholder example.com URL or com.placeholder id is in src/ or config,
 *  - non-test source under src/ uses "owed", "compensatory" or "make up" wording (facts, not advice),
 *  - app.json does not block RECORD_AUDIO on Android or has no ios.privacyManifests,
 *  - package.json version differs from app.json expo.version.
 * Run with `npm run check:release` before building for the stores. CI runs it non-blocking.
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

const FORBIDDEN_WORDS = /\b(?:owed|compensatory|make[ -]up)\b/gi;

/** Returns `{ file, line, word }` for every forbidden advice-style word in non-test files under src/. */
function findForbiddenWords(root = ROOT) {
  const found = [];
  for (const file of walk(path.join(root, 'src'))) {
    if (!EXTENSIONS.has(path.extname(file)) || /\.(?:test|spec)\.[jt]sx?$/.test(file)) continue;
    fs.readFileSync(file, 'utf8')
      .split('\n')
      .forEach((text, i) => {
        for (const m of text.matchAll(FORBIDDEN_WORDS)) {
          found.push({ file: path.relative(root, file), line: i + 1, word: m[0] });
        }
      });
  }
  return found;
}

/** Returns a list of human-readable problems with app.json and package.json. */
function checkConfig(appJson, pkg) {
  const problems = [];
  const expo = (appJson && appJson.expo) || {};
  const blocked = (expo.android && expo.android.blockedPermissions) || [];
  if (!blocked.includes('android.permission.RECORD_AUDIO')) {
    problems.push(
      'app.json: android.blockedPermissions must include android.permission.RECORD_AUDIO.',
    );
  }
  if (!expo.ios || !expo.ios.privacyManifests) {
    problems.push('app.json: ios.privacyManifests is missing.');
  }
  if (!pkg || pkg.version !== expo.version) {
    problems.push(
      `package.json version (${pkg && pkg.version}) does not match app.json expo.version (${expo.version}).`,
    );
  }
  return problems;
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

module.exports = { findPlaceholders, findForbiddenWords, checkConfig };

if (require.main === module) {
  let failed = false;
  const found = findPlaceholders();
  if (found.length > 0) {
    failed = true;
    console.error(
      'Release check failed: placeholder values (example.com URLs or com.placeholder ids) are still present:',
    );
    for (const f of found) console.error(`  ${f.file}:${f.line}  ${f.url}`);
    console.error(
      'Replace them with the real published URLs and the real bundle id (see docs/SETUP.md).',
    );
  }
  const words = findForbiddenWords();
  if (words.length > 0) {
    failed = true;
    console.error('Release check failed: forbidden wording in src/ (facts only, no "owed" time):');
    for (const w of words) console.error(`  ${w.file}:${w.line}  "${w.word}"`);
  }
  const problems = checkConfig(
    readJson(path.join(ROOT, 'app.json')),
    readJson(path.join(ROOT, 'package.json')),
  );
  if (problems.length > 0) {
    failed = true;
    console.error('Release check failed: configuration problems:');
    for (const p of problems) console.error(`  ${p}`);
  }
  if (failed) process.exit(1);
  console.log('Release check passed.');
}
