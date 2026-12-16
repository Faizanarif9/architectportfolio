# RKAAYStudio website

Light, black and white architecture portfolio. Static pages generated from JSON content, served by a small Node.js/Express server that also handles the contact form (Nodemailer). No database, no admin panel.

## Run locally
```
npm install
npm run build      # regenerates every page in /public from /data
npm start          # http://localhost:3000
```
With no SMTP settings the contact form logs the enquiry to the console (development only).

## Go live
1. Copy `.env.example` to `.env`; set `NODE_ENV=production`, the SMTP_* values of the business email, `MAIL_TO`, `MAIL_FROM`. Set `TRUST_PROXY=true` behind a proxy/hosting panel.
2. Optional Google Analytics: set `GA_MEASUREMENT_ID`, then `npm run build`.
3. `npm start` (use pm2 or the host's Node app manager). Point the domain at it and enable SSL.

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
server.js       Express server + POST /api/contact (validation, rate limit, honeypot, helmet CSP)
public/         generated site, css, js, fonts, images
data/           content
```
