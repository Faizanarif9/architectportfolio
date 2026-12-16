'use strict';
const nodemailer = require('nodemailer');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const one = (s) => String(s || '').replace(/[\r\n]+/g, ' ').trim();

function studioMail(cfg, e) {
  const subject = `New website enquiry: ${one(e.projectType) || 'General'} from ${one(e.name)}`;
  const text = [`Name: ${one(e.name)}`, `Email: ${one(e.email)}`, `Phone: ${one(e.phone) || '-'}`, `Project type: ${one(e.projectType) || '-'}`, '', e.message].join('\n');
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#111">
<h2 style="font-weight:500;margin:0 0 14px">New website enquiry</h2>
<table cellpadding="0" cellspacing="0" style="border-collapse:collapse">
<tr><td style="padding:3px 18px 3px 0;color:#777">Name</td><td>${esc(one(e.name))}</td></tr>
<tr><td style="padding:3px 18px 3px 0;color:#777">Email</td><td><a href="mailto:${esc(one(e.email))}">${esc(one(e.email))}</a></td></tr>
<tr><td style="padding:3px 18px 3px 0;color:#777">Phone</td><td>${esc(one(e.phone) || '-')}</td></tr>
<tr><td style="padding:3px 18px 3px 0;color:#777">Project</td><td>${esc(one(e.projectType) || '-')}</td></tr></table>
<p style="white-space:pre-wrap;border-left:2px solid #111;padding-left:14px;margin-top:18px">${esc(e.message)}</p></div>`;
  return { from: cfg.mailFrom, to: cfg.mailTo, replyTo: one(e.email), subject, text, html };
}

function ackMail(cfg, e) {
  const first = one(e.name).split(' ')[0];
  const text = `Hello ${first},\n\nThank you for writing to ${cfg.studioName}. We have received your enquiry and will reply within two working days.\n\nFor anything urgent you can call us on ${cfg.studioPhone}.\n\nWarm regards,\n${cfg.studioName}\n\n---\nYour message:\n${e.message}`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.65;color:#111;max-width:560px">
<p>Hello ${esc(first)},</p>
<p>Thank you for writing to <strong>${esc(cfg.studioName)}</strong>. We have received your enquiry and will reply within two working days.</p>
<p>For anything urgent you can call us on ${esc(cfg.studioPhone)}.</p>
<p>Warm regards,<br>${esc(cfg.studioName)}</p>
<hr style="border:0;border-top:1px solid #ddd;margin:22px 0"><p style="color:#777;white-space:pre-wrap;font-size:13px">${esc(e.message)}</p></div>`;
  return { from: cfg.mailFrom, to: one(e.email), subject: `We received your enquiry - ${cfg.studioName}`, text, html };
}

function createMailer(cfg) {
  if (!cfg.smtp) return { enabled: false };
  const transport = nodemailer.createTransport(cfg.smtp);
  return {
    enabled: true,
    transport,
    sendEnquiry: (e) => transport.sendMail(studioMail(cfg, e)),
    sendAck: (e) => transport.sendMail(ackMail(cfg, e))
  };
}
module.exports = { createMailer, studioMail, ackMail };
