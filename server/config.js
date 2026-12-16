'use strict';
/* Reads the environment once. Nothing else in /server touches process.env. */
const bool = (v) => String(v || '').toLowerCase() === 'true';

function load(env = process.env) {
  const port = Number(env.SMTP_PORT || 587);
  return {
    port: Number(env.PORT || 3000),
    prod: env.NODE_ENV === 'production',
    trustProxy: env.TRUST_PROXY ? (bool(env.TRUST_PROXY) ? 1 : env.TRUST_PROXY) : null,
    ga: (env.GA_MEASUREMENT_ID || '').trim(),
    apiBase: (env.API_BASE_URL || '').trim().replace(/\/$/, ''),
    corsOrigins: (env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean),
    rateLimit: Number(env.RATE_LIMIT || 5),
    smtp: env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS
      ? { host: env.SMTP_HOST, port, secure: port === 465, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } }
      : null,
    mailTo: env.MAIL_TO || env.SMTP_USER || '',
    mailFrom: env.MAIL_FROM || env.SMTP_USER || '',
    autoReply: env.AUTO_REPLY === undefined ? true : bool(env.AUTO_REPLY),
    studioName: env.STUDIO_NAME || 'RKAAYStudio',
    studioPhone: env.STUDIO_PHONE || '+91 7099051010',
    enquiryLog: env.ENQUIRY_LOG === undefined ? 'storage/enquiries.jsonl' : env.ENQUIRY_LOG // "off" disables
  };
}
module.exports = { load };
