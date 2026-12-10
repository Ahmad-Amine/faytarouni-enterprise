const { z } = require('zod');
const { isSupportedE164 } = require('../utils/phone');

const httpsUrlOrEmpty = z.string().trim().refine((value) => {
  if (!value) return true;
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}, 'Must be an HTTPS URL.');

// Bookings, notifications and the dashboard show this name, so a first name
// alone isn't enough.
const fullName = z
  .string()
  .trim()
  .max(80)
  .refine((value) => /\S+\s+\S+/.test(value), 'Please enter your first and last name.')
  .transform((value) => value.replace(/\s+/g, ' '));

const phoneNumber = z.string().trim().refine(isSupportedE164, 'Phone number must include a supported country code.');

const loginSchema = z.object({
  body: z.object({
    email: z.string().email('A valid email is required.'),
    password: z.string().min(1, 'Password is required.'),
  }),
});

// The admin's own profile.
const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(80).optional(),
    phone: phoneNumber.optional(),
    avatarUrl: httpsUrlOrEmpty.optional(),
  }),
});

const updatePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
  }),
});

module.exports = {
  fullName,
  phoneNumber,
  loginSchema,
  updateProfileSchema,
  updatePasswordSchema,
};
