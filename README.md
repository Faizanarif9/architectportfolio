# RKAAYStudio website

Light, black and white architecture portfolio. Static pages generated from JSON content, served by a Node.js/Express server that also runs the contact backend (Nodemailer). No database, no admin panel.

## Run locally
```
npm install
npm run build      # regenerates every page in /public from /data and bundles the Three.js code
npm start          # http://localhost:3000
npm test           # backend tests (validation, mail, log, rate limit, pages)
```
With no SMTP settings the form still works in development: each enquiry is printed to the console and saved to `storage/enquiries.jsonl`.

## Backend (Node + Express, contact form only)
No database and no admin panel, as agreed. `POST /api/contact` does this in order:
1. validates the input (express-validator), drops bots (honeypot field and instant submits), rate-limits per IP;
2. appends the enquiry to `storage/enquiries.jsonl` (a plain file, so nothing is lost if mail fails);
3. emails the studio through Nodemailer (reply-to is the visitor);
4. sends the visitor a short "we received your enquiry" email (`AUTO_REPLY=false` turns it off).

`GET /api/health` (also `/healthz`) returns status for uptime monitors. Helmet CSP, CORS allow-list, compression and graceful shutdown are on. Code is in `server/` (`app.js`, `config.js`, `mailer.js`, `store.js`).

## Go live
**Option A, one Node host (recommended).** Site and form on the same server: Render (`render.yaml` is included), Railway, a VPS, or any Docker host (`docker compose up -d`). Set `NODE_ENV=production`, `TRUST_PROXY=true` and the `SMTP_*`, `MAIL_TO`, `MAIL_FROM` values (see `.env.example`), point the domain at it and enable SSL. Mount `storage/` on a persistent disk if you want to keep the enquiry log.

**Option B, GitHub Pages plus a separate backend.** Pages hosts the static site only. Deploy the Node server (Option A), then in the GitHub repo add the Actions variable `API_BASE_URL` (the server's public URL) and set `CORS_ORIGIN` on the server to the Pages origin. Without a backend the form falls back to opening the visitor's email app.

Optional Google Analytics: set `GA_MEASUREMENT_ID`, then `npm run build`.

## Deployment pipeline
`.github/workflows/ci.yml` builds and tests every push and pull request. `.github/workflows/deploy.yml` builds `public/` and publishes it to the `gh-pages` branch on every push to `main`.

## Editing content
- `data/site.json`: studio name, contact details, services, experience, education.
- `data/projects.json`: project text, facts, image alt text, drawing captions.
- Images live in `public/img/<project>/` (WebP, several widths) and are listed in `data/manifest.json`.
- After any change run `npm run build`.

## Motion
Preloader (first home visit per session), page-transition curtain, smooth scroll, word-by-word headline reveals, scroll-scrubbed intro text, pinned horizontal project rail, image parallax and wipes, hover-preview index, custom cursor and magnetic buttons. Built with GSAP + ScrollTrigger and Lenis, both self-hosted in `public/js/vendor`. Everything switches off for visitors who prefer reduced motion, and on touch devices the cursor effects are skipped.

## Structure
```
build.js        page generator
server.js       entry point
server/         Express app, config, mailer, enquiry log
test/           backend tests (node --test)
Dockerfile, docker-compose.yml, render.yaml   deployment
public/         generated site, css, js, fonts, images
data/           content
```

## Security notes

- **Headers:** helmet sends a strict Content-Security-Policy (no inline scripts or styles), HSTS, `nosniff`, frame and referrer protection. For plain Apache/LiteSpeed hosting the same headers are in `public/.htaccess`.
- **Contact form:** validated on the page and again on the server (Node and PHP): name without links, email, 10-digit phone, project type from a fixed list, message length. Honeypot field, minimum fill time, and a per-IP limit (`RATE_LIMIT`, default 5 per 15 minutes). Line breaks are stripped from every mail header value, and all text in HTML mail is escaped.
- **Auto-reply:** sent to the address the visitor typed, so it never repeats their message, and is limited to 2 per recipient per day.
- **Secrets:** SMTP details live only in environment variables (`.env` is git-ignored; `.env.example` holds placeholders). The Web3Forms access key is public by design.
- **Data:** enquiries are written to `storage/enquiries.jsonl` (mode 600, outside the public folder). It holds personal details, so keep that folder private and clear it when it is no longer needed.
- **Server files:** only `public/` is served; `/api/contact.php`, source files and dotfiles return 404 on the Node server.
- **Dependencies:** `npm audit` reports 0 known vulnerabilities. Re-run it before each release.
