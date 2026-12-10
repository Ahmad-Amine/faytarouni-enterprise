// Sets a new password for the admin account. There is no "forgot password"
// email, so this is the way back in. Run from server/ with the database URL:
//   $env:MONGO_URI = "..."; $env:ADMIN_EMAIL = "owner@example.com"; $env:NEW_ADMIN_PASSWORD = "..."
//   node src/utils/setAdminPassword.js
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Role = require('../models/Role');
const RefreshToken = require('../models/RefreshToken');

async function main() {
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.NEW_ADMIN_PASSWORD || '';
  if (!email || password.length < 8) {
    console.error('Set ADMIN_EMAIL and NEW_ADMIN_PASSWORD (at least 8 characters) first.');
    process.exitCode = 1;
    return;
  }

  await connectDB();
  const adminRole = await Role.findOne({ name: 'admin' });
  const admin = await User.findOne({ email, role: adminRole?._id });
  if (!admin) {
    console.error(`No admin account with the email ${email}.`);
    process.exitCode = 1;
    return;
  }

  admin.password = password;
  admin.isActive = true;
  await admin.save();
  // Signs out every device that was still signed in with the old password.
  await RefreshToken.updateMany({ user: admin._id, revokedAt: null }, { revokedAt: new Date() });
  console.log(`Password changed for ${email}. Sign in at /admin/login.`);
}

main()
  .catch((err) => {
    console.error(`Could not change the password: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
