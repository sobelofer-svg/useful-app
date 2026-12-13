/* global __dirname */
// Renders printables.html to landing/downloads/iep-parent-printables.pdf
// Usage: npm run build:printables  (needs playwright + chromium installed)
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const src = path.join(__dirname, 'printables.html');
  const out = path.join(__dirname, '..', '..', 'landing', 'downloads', 'iep-parent-printables.pdf');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + src);
  await page.pdf({ path: out, format: 'Letter', printBackground: true, preferCSSPageSize: true });
  await browser.close();
  console.log('Wrote ' + out);
})();
