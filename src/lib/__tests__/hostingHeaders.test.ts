import { readFileSync } from 'fs';
import { join } from 'path';

const root = join(__dirname, '..', '..', '..', 'public');
const headers = readFileSync(join(root, '_headers'), 'utf8');
const csp = (headers.match(/Content-Security-Policy: (.*)/) ?? [])[1] ?? '';

describe('public/_headers', () => {
  it('applies to every path', () => {
    expect(headers.split('\n')[0]).toBe('/*');
  });

  it.each([
    'Cross-Origin-Opener-Policy: same-origin',
    'Cross-Origin-Embedder-Policy: require-corp',
    'X-Robots-Tag: noindex, nofollow',
    'Referrer-Policy: no-referrer',
    'X-Content-Type-Options: nosniff',
    'Permissions-Policy: camera=(), microphone=(), geolocation=()',
  ])('contains %s', (line) => {
    expect(headers).toContain(`  ${line}\n`);
  });

  it.each([
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self' blob:",
    "connect-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ])('CSP has %s', (directive) => {
    expect(csp.split('; ')).toContain(directive);
  });

  it('CSP allows no remote hosts or unsafe scripts', () => {
    expect(csp).not.toMatch(/https?:|\*/);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-/);
  });

  it('has the SPA fallback and a robots.txt that disallows all', () => {
    expect(readFileSync(join(root, '_redirects'), 'utf8').trim()).toBe('/* /index.html 200');
    expect(readFileSync(join(root, 'robots.txt'), 'utf8')).toContain('Disallow: /');
  });
});
