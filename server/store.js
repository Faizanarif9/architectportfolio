'use strict';
/* Append-only enquiry log (one JSON object per line). A safety net so an enquiry
   is never lost if the mail server is down. It is a plain file, not a database. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function createStore(file, root) {
  if (!file || file === 'off') return { enabled: false, async save() { return null; } };
  const target = path.isAbsolute(file) ? file : path.join(root, file);
  return {
    enabled: true,
    file: target,
    async save(entry) {
      const rec = { id: crypto.randomUUID(), at: new Date().toISOString(), ...entry };
      try {
        await fs.promises.mkdir(path.dirname(target), { recursive: true });
        await fs.promises.appendFile(target, JSON.stringify(rec) + '\n', { mode: 0o600 });
        return rec.id;
      } catch (err) {
        console.error('Enquiry log error:', err.message);
        return null;
      }
    }
  };
}
module.exports = { createStore };
