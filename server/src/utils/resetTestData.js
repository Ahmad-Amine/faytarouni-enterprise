// One-time cleanup before going live: deletes the bookings, WhatsApp chats,
// sales and logs made while testing, and resets each barber's counters.
// Kept: barbers, services, categories, products, suppliers, purchase orders,
// taxes, locations, settings, opening hours, holidays, WhatsApp templates,
// the admin account and its phone-notification devices. Product stock is not
// changed.
//
// Dry run by default (only counts). Download a backup first, then:
//   node src/utils/resetTestData.js --confirm
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Appointment = require('../models/Appointment');
const AppointmentArchive = require('../models/AppointmentArchive');
const BookingMutex = require('../models/BookingMutex');
const ProductSale = require('../models/ProductSale');
const Barber = require('../models/Barber');
const { Notification, AuditLog } = require('../models/System');
const { WhatsAppConversation, WhatsAppMessage, StaffBroadcast } = require('../models/WhatsApp');

const confirm = process.argv.includes('--confirm');

const TO_DELETE = [
  ['Appointments', Appointment],
  ['Archived appointments', AppointmentArchive],
  ['Booking locks', BookingMutex],
  ['WhatsApp chats', WhatsAppConversation],
  ['WhatsApp messages', WhatsAppMessage],
  ['Staff broadcasts', StaffBroadcast],
  ['Product sales', ProductSale],
  ['Notifications', Notification],
  ['Activity log entries', AuditLog],
];

const EMPTY_STATS = { completedAppointments: 0, totalRevenue: 0, averageRating: 0, ratingCount: 0 };

async function main() {
  await connectDB();

  const plan = {};
  for (const [label, Model] of TO_DELETE) plan[label] = await Model.countDocuments();
  plan['Barber counters to reset'] = await Barber.countDocuments();

  console.log(confirm ? 'Deleting:' : 'Dry run. Would delete:');
  console.table(plan);
  console.log('Kept: barbers, services, categories, products (stock unchanged), suppliers, purchase orders, settings, hours, holidays, WhatsApp templates, the admin account.');

  if (!confirm) {
    console.log('\nNothing was changed. Download a backup, then run again with --confirm.');
    return;
  }

  for (const [, Model] of TO_DELETE) await Model.deleteMany({});
  await Barber.updateMany({}, { $set: { stats: EMPTY_STATS } });
  console.log('\nDone. The shop starts from a clean slate.');
}

main()
  .catch((err) => {
    console.error(`Reset failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
