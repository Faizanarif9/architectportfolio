'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../server/app');
const { load } = require('../server/config');

const cfg = (extra = {}) => ({ ...load({ NODE_ENV: 'test', RATE_LIMIT: '100' }), ...extra });
const good = { name: 'Asha Das', email: 'asha@example.com', phone: '98765 43210', projectType: 'Residential', message: 'We would like a bamboo house on a flood-prone plot.' };

async function run(app, fn) {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  try { return await fn(base); } finally { srv.close(); }
}
const post = (base, body) => fetch(base + '/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const fakeMailer = (fail) => { const sent = []; return { sent, enabled: true, sendEnquiry: async (e) => { if (fail) throw new Error('smtp down'); sent.push(['studio', e]); }, sendAck: async (e) => { sent.push(['ack', e]); } }; };
const tmpLog = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rk-')), 'e.jsonl');
const fileStore = (f) => require('../server/store').createStore(f, '/');

test('health endpoint reports status', async () => {
  await run(createApp({ config: cfg(), mailer: { enabled: false }, store: { enabled: false, save: async () => null } }), async (b) => {
    const j = await (await fetch(b + '/api/health')).json();
    assert.equal(j.ok, true); assert.equal(j.mail, false);
  });
});

test('valid enquiry is mailed, logged and acknowledged', async () => {
  const m = fakeMailer(); const f = tmpLog();
  await run(createApp({ config: cfg(), mailer: m, store: fileStore(f) }), async (b) => {
    const r = await post(b, good); const j = await r.json();
    assert.equal(r.status, 200); assert.equal(j.ok, true); assert.equal(j.delivered, true);
  });
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(m.sent.map((s) => s[0]), ['studio', 'ack']);
  const rec = JSON.parse(fs.readFileSync(f, 'utf8').trim());
  assert.equal(rec.email, 'asha@example.com'); assert.ok(rec.id);
});

test('mail failure still succeeds when the enquiry was logged', async () => {
  const f = tmpLog();
  await run(createApp({ config: cfg(), mailer: fakeMailer(true), store: fileStore(f) }), async (b) => {
    const r = await post(b, good); const j = await r.json();
    assert.equal(r.status, 200); assert.equal(j.delivered, false);
  });
  assert.ok(fs.readFileSync(f, 'utf8').includes('asha@example.com'));
});

test('fails honestly when nothing could be mailed or stored', async () => {
  await run(createApp({ config: cfg({ prod: true }), mailer: { enabled: false }, store: { enabled: false, save: async () => null } }), async (b) => {
    assert.equal((await post(b, good)).status, 503);
  });
});

test('validation rejects bad input', async () => {
  await run(createApp({ config: cfg(), mailer: fakeMailer(), store: { enabled: false, save: async () => null } }), async (b) => {
    for (const bad of [{ ...good, name: '' }, { ...good, email: 'nope' }, { ...good, message: 'short' }, { ...good, phone: 'abc' }, { ...good, name: 'Visit http://spam.example now' }, { ...good, name: 'a@b.com' }, { ...good, phone: '12345' }, { ...good, phone: '+91 98765 43210' }, { ...good, phone: '987654321012' }, { ...good, projectType: 'Spaceship' }]) {
      assert.equal((await post(b, bad)).status, 400, JSON.stringify(bad));
    }
  });
});

test('honeypot and instant submits are silently dropped', async () => {
  const m = fakeMailer();
  await run(createApp({ config: cfg(), mailer: m, store: { enabled: false, save: async () => null } }), async (b) => {
    assert.equal((await post(b, { ...good, website: 'http://spam' })).status, 200);
    assert.equal((await post(b, { ...good, ms: 100 })).status, 200);
  });
  assert.equal(m.sent.length, 0);
});

test('rate limit applies', async () => {
  await run(createApp({ config: cfg({ rateLimit: 2 }), mailer: fakeMailer(), store: { enabled: false, save: async () => null } }), async (b) => {
    await post(b, good); await post(b, good);
    assert.equal((await post(b, good)).status, 429);
  });
});

test('site pages and 404 are served', async () => {
  await run(createApp({ config: cfg(), mailer: { enabled: false }, store: { enabled: false, save: async () => null } }), async (b) => {
    for (const p of ['/', '/projects', '/about', '/services', '/contact', '/projects/chang-ghar']) assert.equal((await fetch(b + p)).status, 200, p);
    assert.equal((await fetch(b + '/nope')).status, 404);
    assert.equal((await fetch(b + '/api/nope')).status, 404);
  });
});

test('auto-reply is limited per recipient and never repeats the visitor message', async () => {
  const m = fakeMailer();
  await run(createApp({ config: cfg(), mailer: m, store: { enabled: false, save: async () => null } }), async (b) => {
    for (let i = 0; i < 4; i++) assert.equal((await post(b, good)).status, 200);
  });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(m.sent.filter((s) => s[0] === 'ack').length, 2);
  const { ackMail } = require('../server/mailer');
  const ack = ackMail(cfg(), { ...good, name: 'Asha <b>x</b> Das' });
  assert.ok(!ack.text.includes(good.message) && !ack.html.includes(good.message));
  assert.ok(!ack.html.includes('<b>'));
});

test('health endpoint exposes no uptime or file details', async () => {
  await run(createApp({ config: cfg(), mailer: { enabled: false }, store: { enabled: true, save: async () => null } }), async (b) => {
    const j = await (await fetch(b + '/api/health')).json();
    assert.deepEqual(Object.keys(j).sort(), ['mail', 'ok']);
  });
});
