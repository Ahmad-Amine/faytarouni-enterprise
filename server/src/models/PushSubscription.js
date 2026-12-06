const mongoose = require('mongoose');

// One row per browser or installed app that turned on phone notifications.
// The preferences belong to the device, so a phone and a laptop can differ.
const pushSubscriptionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    userAgent: { type: String, default: '', maxlength: 300 },
    prefs: {
      newBooking: { type: Boolean, default: true },
      bookingChanged: { type: Boolean, default: true },
      // For barbers: only appointments booked with them.
      onlyMine: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PushSubscription', pushSubscriptionSchema);
