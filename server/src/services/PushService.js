const webpush = require('web-push');
const env = require('../config/env');
const logger = require('../utils/logger');
const ApiError = require('../utils/ApiError');
const PushSubscription = require('../models/PushSubscription');
const Role = require('../models/Role');
const User = require('../models/User');
const { PERMISSIONS } = require('../config/constants');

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

function isStaff(user) {
  return Boolean(user?.role?.name && user.role.name !== 'customer');
}

async function saveSubscription(user, { subscription, prefs = {}, userAgent = '' }) {
  if (!isConfigured()) throw new ApiError(503, 'Phone notifications are not set up on the server yet.');
  if (!isStaff(user)) throw ApiError.forbidden();

  const prefUpdates = Object.fromEntries(Object.entries(prefs).map(([key, value]) => [`prefs.${key}`, value]));
  // The same browser can be handed to another staff member, so the endpoint
  // always moves to whoever saved it last.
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

// Staff who can see every appointment get all of them; anyone else, and anyone
// who chose "only mine", gets the ones booked with their own barber profile.
async function notifyAppointment(kind, { barberUserId, title, body, url }) {
  if (!isConfigured()) return;
  try {
    ensureVapid();
    const roles = await Role.find({ name: { $ne: 'customer' }, permissions: PERMISSIONS.APPOINTMENTS_VIEW_ALL }).select('_id');
    const users = await User.find({ role: { $in: roles.map((r) => r._id) }, isActive: { $ne: false } }).select('_id');
    const seesAll = new Set(users.map((u) => String(u._id)));
    const barberUser = barberUserId ? String(barberUserId) : null;

    const candidates = [...seesAll, ...(barberUser ? [barberUser] : [])];
    const subscriptions = await PushSubscription.find({ user: { $in: candidates }, [`prefs.${kind}`]: true });
    const wanted = subscriptions.filter((s) => {
      const own = barberUser === String(s.user);
      return s.prefs.onlyMine ? own : own || seesAll.has(String(s.user));
    });

    const results = await Promise.all(wanted.map((s) => deliver(s, { title, body, url, tag: `${kind}-${Date.now()}` })));
    logger.info('[push] appointment notification', {
      kind,
      staffWhoSeeAll: seesAll.size,
      devices: subscriptions.length,
      sending: wanted.length,
      delivered: results.filter(Boolean).length,
    });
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
