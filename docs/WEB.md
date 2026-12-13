# Web preview

The same app runs in a desktop browser (Chrome, Edge, Firefox, Safari). Data stays in that browser only.

## Build

```
npx expo export -p web
```

This writes the static site to `dist/`. `public/_headers`, `public/_redirects` and `public/robots.txt` are copied into `dist/` automatically.

## Deploy to Netlify (private preview)

No build runs on Netlify. Upload the `dist` folder (drag and drop in the Netlify UI, or `netlify deploy --dir=dist`). Keep the site private (password or team-only access) while it is a preview.

## Headers needed

Netlify applies `dist/_headers` itself. Any other host must send the same headers on every path:

- `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` (the browser SQLite needs `SharedArrayBuffer`).
- A strict `Content-Security-Policy`: `'self'` only for scripts, workers, images, fonts, styles and connections, plus `'wasm-unsafe-eval'` (SQLite wasm), `blob:` for workers, frames, images and connections (photo handling, print frame), `data:` for images and fonts. No remote hosts.
- `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, and a `Permissions-Policy` denying camera, microphone and geolocation.

`public/_redirects` (`/* /index.html 200`) makes every path load the single-page app. A Jest test (`src/lib/__tests__/hostingHeaders.test.ts`) checks these files.

## Behavior notes

- One tab at a time: a second tab shows "Minutelle is open in another tab. Close the other tab, then reload this one."
- Browsers without file storage (for example some private windows) show a message that data cannot be saved there.
- The app asks the browser once, after consent, to keep its data (`navigator.storage.persist()`). Browsers can still clear site data, so Settings suggests exporting a backup now and then.
