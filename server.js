require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === 'production';
const GA = !!(process.env.GA_MEASUREMENT_ID || '').trim();
const PUB = path.join(__dirname, 'public');

if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : process.env.TRUST_PROXY);
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"].concat(GA ? ['https://www.googletagmanager.com'] : []),
      'style-src': ["'self'"],
      'img-src': ["'self'", 'data:'].concat(GA ? ['https://www.google-analytics.com', 'https://www.googletagmanager.com'] : []),
      'font-src': ["'self'"],
      'connect-src': ["'self'"].concat(GA ? ['https://www.google-analytics.com', 'https://*.analytics.google.com', 'https://www.googletagmanager.com'] : []),
      'frame-src': ['https://www.google.com'],
      'object-src': ["'none'"],
      'upgrade-insecure-requests': PROD ? [] : null
    }
  },
  crossOriginEmbedderPolicy: false
}));

const origins = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use('/api', cors({ origin: origins.length ? origins : false }));
app.use('/api', express.json({ limit: '20kb' }));

/* ---------- mail ---------- */
const smtpReady = !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
const transporter = smtpReady ? nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: Number(process.env.SMTP_PORT || 587) === 465,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
}) : null;

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.RATE_LIMIT || 5),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many enquiries from this connection. Please try again later.' }
});

const clean = (s) => String(s || '').replace(/[\r\n]+/g, ' ').trim();

app.post('/api/contact', limiter, [
  body('name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Please enter your name.'),
  body('email').isString().trim().isEmail().isLength({ max: 160 }).withMessage('Please enter a valid email address.'),
  body('phone').optional({ values: 'falsy' }).isString().trim().isLength({ max: 30 }).withMessage('Phone number is too long.'),
  body('projectType').optional({ values: 'falsy' }).isString().trim().isLength({ max: 60 }),
  body('message').isString().trim().isLength({ min: 10, max: 4000 }).withMessage('Please tell us a little about your project.')
], async (req, res) => {
  // honeypot: pretend success so bots learn nothing
  if (req.body && req.body.website) return res.json({ ok: true });

  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

  const { name, email, phone, projectType, message } = req.body;
  const subject = `New website enquiry: ${clean(projectType) || 'General'} from ${clean(name)}`;
  const text = [
    `Name: ${clean(name)}`,
    `Email: ${clean(email)}`,
    `Phone: ${clean(phone) || '-'}`,
    `Project type: ${clean(projectType) || '-'}`,
    '',
    String(message).trim()
  ].join('\n');

  if (!transporter) {
    if (PROD) {
      console.error('Contact form: SMTP is not configured.');
      return res.status(503).json({ error: 'The contact form is temporarily unavailable. Please email or call us directly.' });
    }
    console.log('\n[dev] Enquiry received (SMTP not configured, nothing sent):\n' + text + '\n');
    return res.json({ ok: true, dev: true });
  }

  try {
    await transporter.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to: process.env.MAIL_TO || process.env.SMTP_USER,
      replyTo: clean(email),
      subject,
      text
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Contact form mail error:', err.message);
    res.status(502).json({ error: 'We could not send your message right now. Please email or call us directly.' });
  }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

/* ---------- static site ---------- */
// /projects is both a page and a folder, so serve the page explicitly
app.get(['/projects', '/projects/'], (req, res) => res.sendFile(path.join(PUB, 'projects.html')));
app.use(express.static(PUB, { extensions: ['html'], maxAge: PROD ? '7d' : 0, index: 'index.html' }));
app.use((req, res) => res.status(404).sendFile(path.join(PUB, '404.html')));

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong.' });
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`RKAAYStudio running at http://localhost:${PORT}`));
}
module.exports = app;
