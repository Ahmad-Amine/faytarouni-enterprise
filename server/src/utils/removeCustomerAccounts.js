// One-time cleanup after customers stopped having accounts:
// - deletes every customer account and what only belonged to it,
// - keeps staff accounts (they can no longer sign in) and copies each linked
//   barber's phone number onto the barber profile for staff broadcasts,
// - deletes the data of removed features: reviews, coupons, email templates.
// Bookings keep the customer's name and phone.
//
// Dry run by default (only counts). Download a backup first, then:
//   node src/utils/removeCustomerAccounts.js --confirm
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const describeDatabase = require('./describeDatabase');
const Role = require('../models/Role');
const User = require('../models/User');
const Barber = require('../models/Barber');
const Appointment = require('../models/Appointment');
const RefreshToken = require('../models/RefreshToken');
const PushSubscription = require('../models/PushSubscription');
const { Notification } = require('../models/System');
const { WhatsAppConversation } = require('../models/WhatsApp');

const confirm = process.argv.includes('--confirm');

// Counts what would change; applies it only with { confirm: true }. Also used
// by the one-time startup cleanup (utils/oneTimeCleanup.js).
async function removeCustomerAccounts({ confirm: apply = false } = {}) {
  const db = mongoose.connection.db;

  const customerRole = await Role.findOne({ name: 'customer' });
  const adminRole = await Role.findOne({ name: 'admin' });
  const customerIds = customerRole ? (await User.find({ role: customerRole._id }).select('_id')).map((u) => u._id) : [];
  const nonAdminIds = (await User.find({ role: { $ne: adminRole?._id } }).select('_id')).map((u) => u._id);

  const linkedBarbers = await Barber.find({ user: { $ne: null }, $or: [{ phone: '' }, { phone: null }, { phone: { $exists: false } }] });
  const staffPhones = [];
  for (const barber of linkedBarbers) {
    const user = await User.findById(barber.user).select('name phone');
    if (user?.phone) staffPhones.push({ barber, phone: user.phone });
  }

  const collections = new Set((await db.listCollections().toArray()).map((c) => c.name));
  const count = (name) => (collections.has(name) ? db.collection(name).countDocuments() : Promise.resolve(0));

  const plan = {
    customerAccounts: customerIds.length,
    bookingsToUnlink: await Appointment.countDocuments({ customer: { $in: customerIds } }),
    chatsToUnlink: await WhatsAppConversation.countDocuments({ user: { $in: customerIds } }),
    customerNotifications: await Notification.countDocuments({ audience: 'customer' }),
    nonAdminSessions: await RefreshToken.countDocuments({ user: { $in: nonAdminIds } }),
    nonAdminPhoneNotificationDevices: await PushSubscription.countDocuments({ user: { $in: nonAdminIds } }),
    barberPhonesToCopy: staffPhones.length,
    reviews: await count('reviews'),
    coupons: await count('coupons'),
    emailTemplates: await count('emailtemplates'),
  };
  if (!apply) return plan;

  for (const { barber, phone } of staffPhones) await Barber.updateOne({ _id: barber._id }, { phone });
  await Appointment.updateMany({ customer: { $in: customerIds } }, { customer: null });
  await WhatsAppConversation.updateMany({ user: { $in: customerIds } }, { user: null });
  await Notification.deleteMany({ $or: [{ audience: 'customer' }, { user: { $in: customerIds } }] });
  await RefreshToken.deleteMany({ user: { $in: nonAdminIds } });
  await PushSubscription.deleteMany({ user: { $in: nonAdminIds } });
  await User.deleteMany({ _id: { $in: customerIds } });
  for (const name of ['reviews', 'coupons', 'emailtemplates']) {
    if (collections.has(name)) await db.collection(name).drop();
  }
  return plan;
}

async function main() {
  await connectDB();
  console.log(`Database: ${describeDatabase()}`);
  const plan = await removeCustomerAccounts({ confirm });
  console.log(confirm ? 'Removed or changed:' : 'Dry run. Would remove or change:');
  console.table(plan);
  console.log(confirm ? '\nDone.' : '\nNothing was changed. Download a backup, then run again with --confirm.');
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error(`Cleanup failed: ${err.message}`);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { removeCustomerAccounts };
