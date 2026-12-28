'use strict';
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const { rateLimit } = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const { load } = require('./config');
const { createMailer } = require('./mailer');
const { createStore } = require('./store');

const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const TYPES = ['Residential', 'Commercial', 'Sports and public', 'Pavilion or structure', 'Working drawings', 'Other'];

function createApp(opts = {}) {
  const cfg = opts.config || load();
  const mailer = opts.mailer || createMailer(cfg);
  const store = opts.store || createStore(cfg.enquiryLog, ROOT);
  const app = express();

  if (cfg.trustProxy) app.set('trust proxy', cfg.trustProxy);
  app.disable('x-powered-by');
  app.use(compression());

  const ga = !!cfg.ga;
  const api = cfg.apiBase ? [cfg.apiBase] : [];
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"].concat(ga ? ['https://www.googletagmanager.com'] : []),
        'style-src': ["'self'"],
        'img-src': ["'self'", 'data:'].concat(ga ? ['https://www.google-analytics.com', 'https://www.googletagmanager.com'] : []),
        'font-src': ["'self'"],
        'connect-src': ["'self'", 'https://api.web3forms.com'].concat(api, ga ? ['https://www.google-analytics.com', 'https://*.analytics.google.com', 'https://www.googletagmanager.com'] : []),
        'frame-src': ['https://www.google.com'],
        'object-src': ["'none'"],
        'upgrade-insecure-requests': cfg.prod ? [] : null
      }
    },
    crossOriginEmbedderPolicy: false
  }));

  app.use('/api', cors({ origin: cfg.corsOrigins.length ? cfg.corsOrigins : false }));
  app.use('/api', express.json({ limit: '20kb' }));

  /* ---------- health ---------- */
  const health = (req, res) => res.json({ ok: true, mail: !!mailer.enabled });
  app.get(['/api/health', '/healthz'], health);

  /* ---------- contact ---------- */
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: cfg.rateLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many enquiries from this connection. Please try again later.' }
  });

  // The auto-reply goes to an address the visitor typed, so cap it per recipient (stops the form being used to pester someone).
  const acked = new Map();
  const ackAllowed = (email) => {
    const k = String(email).toLowerCase(), now = Date.now(), list = (acked.get(k) || []).filter((t) => t > now - 864e5);
    if (list.length >= 2) { acked.set(k, list); return false; }
    list.push(now); acked.set(k, list);
    if (acked.size > 5000) acked.delete(acked.keys().next().value);
    return true;
  };

  const rules = [
    body('name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Please enter your name.').bail().custom((v) => !/(https?:|www\.|@|[<>]|\.[a-z]{2,}\/)/i.test(v)).withMessage('Please enter your name only, without links or email addresses.'),
    body('email').isString().trim().isEmail().withMessage('Please enter a valid email address.').bail().isLength({ max: 160 }).withMessage('Please enter a valid email address.'),
    body('phone').optional({ values: 'falsy' }).isString().trim().custom((v) => /^[0-9\s-]+$/.test(v) && v.replace(/\D/g, '').length === 10).withMessage('Please enter a 10-digit phone number.'),
    body('projectType').optional({ values: 'falsy' }).isString().trim().isIn(TYPES).withMessage('Please choose a project type from the list.'),
    body('message').isString().trim().isLength({ min: 10, max: 4000 }).withMessage('Please tell us a little about your project.')
  ];

  app.post('/api/contact', limiter, rules, async (req, res) => {
    const b = req.body || {};
    // Honeypot or an implausibly fast submit: pretend success so bots learn nothing.
    if (b.website || (typeof b.ms === 'number' && b.ms < 1200)) return res.json({ ok: true });

    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

    const enquiry = {
      name: String(b.name).trim(), email: String(b.email).trim(), phone: String(b.phone || '').trim(),
      projectType: String(b.projectType || '').trim(), message: String(b.message).trim()
    };

    const id = await store.save(enquiry);       // 1. keep a copy first
    let mailed = false;
    if (mailer.enabled) {
      try { await mailer.sendEnquiry(enquiry); mailed = true; }   // 2. notify the studio
      catch (err) { console.error('Contact form mail error:', err.message); }
      if (mailed && cfg.autoReply && ackAllowed(enquiry.email)) mailer.sendAck(enquiry).catch((err) => console.error('Auto-reply error:', err.message)); // 3. acknowledge the sender
    } else if (!cfg.prod) {
      console.log('\n[dev] Enquiry received (SMTP not configured):\n' + JSON.stringify(enquiry, null, 2) + '\n');
    }

    if (mailed || id) return res.json({ ok: true, delivered: mailed });
    console.error('Contact form: could not mail or store the enquiry.');
    return res.status(503).json({ error: 'We could not take your message right now. Please email or call us directly.' });
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  /* ---------- static site ---------- */
  // /projects is both a page and a folder, so serve the page explicitly
  app.get(['/projects', '/projects/'], (req, res) => res.sendFile(path.join(PUB, 'projects.html')));
  app.use(express.static(PUB, { extensions: ['html'], maxAge: cfg.prod ? '7d' : 0, index: 'index.html' }));
  app.use((req, res) => res.status(404).sendFile(path.join(PUB, '404.html')));

  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' });
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Invalid request.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong.' });
  });

  return app;
}
module.exports = { createApp, TYPES };
