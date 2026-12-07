const crypto = require('crypto');
const env = require('../config/env');

function sameSecret(given, expected) {
  const a = Buffer.from(String(given));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Browsers reach the API through the frontend server (client/server.js), so
// req.ip is that server's address for every visitor. The frontend passes the
// visitor's address in X-Client-IP together with the shared PROXY_SECRET, and
// only then is it believed. Anyone calling the API directly keeps req.ip.
function clientIp(req) {
  if (env.proxySecret) {
    const given = req.get('x-proxy-secret');
    const forwarded = (req.get('x-client-ip') || '').trim();
    if (given && forwarded && forwarded.length <= 64 && sameSecret(given, env.proxySecret)) return forwarded;
  }
  return req.ip || '';
}

module.exports = clientIp;
