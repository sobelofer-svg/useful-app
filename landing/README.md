# Minutelle waitlist landing page

Static page for the Minutelle ("Minutelle: IEP Service Log") demand test. Hosted on Netlify (free plan); signups are collected by Netlify Forms (no backend, no analytics). Plain HTML and inline CSS, no build step, no external fonts or scripts.

Deletion requests go to iepminutes@gmail.com.

Deploy: Netlify → Add new site → Import from GitHub → this repo, base directory `landing`, no build command, publish directory `landing`. Signups appear under Site → Forms → waitlist (enable form detection if asked).

## Guides and SEO

`guides/` holds free, static how-to pages (hub plus four guides) meant to bring parents in from search. Each page is standalone HTML with inline CSS, a canonical URL, Open Graph tags and JSON-LD (Article, FAQPage, HowTo where it fits). `sitemap.xml` and `robots.txt` sit at the root; add new pages to the sitemap and update `lastmod` when content changes. Guide copy is general information only: keep it neutral, factual and free of legal advice. The waitlist form has id `waitlist`, which the guide CTAs link to (`/#waitlist`).

## Free printable pack

`downloads/iep-parent-printables.pdf` is a free, ungated direct download (4 pages, US Letter). Its source is `scripts/printables/printables.html` (kept outside `landing/` so it is not served). To regenerate after editing: `npm run build:printables` (uses Playwright chromium, which must already be installed).
