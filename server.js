'use strict';
require('dotenv').config();
const { createApp } = require('./server/app');
const { load } = require('./server/config');

const app = createApp();
module.exports = app;

if (require.main === module) {
  const cfg = load();
  const srv = app.listen(cfg.port, () => console.log(`RKAAYStudio running at http://localhost:${cfg.port} (mail ${cfg.smtp ? 'on' : 'off'})`));
  const stop = () => srv.close(() => process.exit(0));
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
