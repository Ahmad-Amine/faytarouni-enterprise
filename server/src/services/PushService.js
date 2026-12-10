const webpush = require('web-push');
const env = require('../config/env');
const logger = require('../utils/logger');
const ApiError = require('../utils/ApiError');
const PushSubscription = require('../models/PushSubscription');
const Role = require('../models/Role');
const User = require('../models/User');

let vapidReady = false;

function isConfigured() {
  const { publicKey, privateKey, subject } = env.push;
  return Boolean(publicKey && privateKey && subject);
}

function ensureVapid() {
  if (!vapidReady) {
    webpush.setVapidDetails(env.push.subject, env.push.publicKey, env.push.privateKey);
    vapidReady = true;
  }
}

async function saveSubscription(user, { subscription, prefs = {}, userAgent = '' }) {
  if (!isConfigured()) throw new ApiError(503, 'Phone notifications are not set up on the server yet.');

  const prefUpdates = Object.fromEntries(Object.entries(prefs).map(([key, value]) => [`prefs.${key}`, value]));
    // If the same browser is saved again, it belongs to whoever saved it last.
  return PushSubscription.findOneAndUpdate(
    { endpoint: subscription.endpoint },
    { $set: { user: user._id, keys: subscription.keys, userAgent: userAgent.slice(0, 300), ...prefUpdates } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

function findSubscription(user, endpoint) {
  return PushSubscription.findOne({ endpoint, user: user._id });
}

function removeSubscription(user, endpoint) {
  return PushSubscription.deleteOne({ endpoint, user: user._id });
}

// Push services answer 404 or 410 once a browser unsubscribed or the app was
// removed, and those rows are deleted so they aren't tried again.
async function deliver(subscription, payload) {
  try {
    await webpush.sendNotification(
      { endpoint: subscription.endpoint, keys: subscription.keys },
      JSON.stringify(payload),
      { TTL: 60 * 60, urgency: 'high' }
    );
    return true;
  } catch (err) {
    if (err.statusCode === 404 || err.statusCode === 410) {
      await PushSubscription.deleteOne({ _id: subscription._id });
    } else {
      logger.warn('[push] send failed', { status: err.statusCode, error: err.message });
    }
    return false;
  }
}

async function sendTest(user) {
  if (!isConfigured()) throw new ApiError(503, 'Phone notifications are not set up on the server yet.');
  ensureVapid();
  const subscriptions = await PushSubscription.find({ user: user._id });
  const results = await Promise.all(
    subscriptions.map((s) => deliver(s, { title: 'Faytarouni', body: 'Phone notifications are working.', url: '/admin', tag: 'test' }))
  );
  return { devices: subscriptions.length, delivered: results.filter(Boolean).length };
}

// Goes to every device the admin turned on for this kind of notification.
async function notifyAppointment(kind, { title, body, url }) {
  if (!isConfigured()) return;
  try {
    ensureVapid();
    const adminRole = await Role.findOne({ name: 'admin' }).select('_id');
    const admins = await User.find({ role: adminRole?._id, isActive: { $ne: false } }).select('_id');
    const subscriptions = await PushSubscription.find({ user: { $in: admins.map((u) => u._id) }, [`prefs.${kind}`]: true });

    const results = await Promise.all(subscriptions.map((s) => deliver(s, { title, body, url, tag: `${kind}-${Date.now()}` })));
    logger.info('[push] appointment notification', { kind, devices: subscriptions.length, delivered: results.filter(Boolean).length });
  } catch (err) {
    logger.warn('[push] appointment notification skipped', { kind, error: err.message });
  }
}

module.exports = {
  isConfigured,
  publicKey: () => env.push.publicKey,
  saveSubscription,
  findSubscription,
  removeSubscription,
  sendTest,
  notifyAppointment,
};
