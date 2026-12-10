/** @jest-environment node */
/* global it, expect */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { findPlaceholders } = require('../check-release');

function tmpProject(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'release-check-'));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), content);
  }
  return root;
}

it('finds example.com URLs with file and line', () => {
  const root = tmpProject({
    'src/config.ts': "export const A = 'x';\nexport const P = 'https://example.com/privacy';\n",
    'src/ok.ts': "export const B = 'https://myapp.dev/terms';\n",
  });
  expect(findPlaceholders(root)).toEqual([
    { file: path.join('src', 'config.ts'), line: 2, url: 'https://example.com/privacy' },
  ]);
});

it('passes when there are none, and ignores tests', () => {
  const root = tmpProject({
    'src/config.ts': "export const P = 'https://myapp.dev/privacy';\n",
    'src/__tests__/a.test.ts': "const u = 'https://example.com/x';\n",
  });
  expect(findPlaceholders(root)).toEqual([]);
});

it('finds the placeholder bundle id', () => {
  const root = tmpProject({
    'app.json': '{ "ios": { "bundleIdentifier": "com.placeholder.ieptracker" } }\n',
  });
  expect(findPlaceholders(root, ['app.json'])).toEqual([
    { file: 'app.json', line: 1, url: 'com.placeholder.ieptracker' },
  ]);
});
