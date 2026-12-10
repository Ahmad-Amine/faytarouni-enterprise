const { z } = require('zod');
const { objectId } = require('./common');
const { fullName, phoneNumber } = require('./authValidators');

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const bookingFields = {
  barberId: objectId,
  serviceIds: z.array(objectId).min(1, 'At least one service must be selected.'),
  date: z.string().min(1, 'Date is required.'),
  startTime: z.string().regex(timeRegex, 'A valid time is required.'),
  customerPhone: phoneNumber,
  locationId: objectId.optional(),
};

// Customers book without an account, so the full name and phone are required.
const createAppointmentSchema = z.object({
  body: z.object({ ...bookingFields, customerName: fullName }).strict(),
});

// The admin may only know a walk-in's first name.
const walkInSchema = z.object({
  body: z.object({ ...bookingFields, customerName: z.string().trim().min(1, 'Name is required.').max(80) }),
});

const lookupByPhoneSchema = z.object({
  body: z.object({ phone: phoneNumber }),
});

const cancelByPhoneSchema = z.object({
  body: z.object({ phone: phoneNumber }),
  params: z.object({ id: objectId }),
});

const statusChangeSchema = z.object({
  body: z.object({
    status: z.enum(['pending', 'confirmed', 'rejected', 'canceled', 'completed', 'no_show']),
    adminNote: z.string().optional(),
    paymentMethod: z.enum(['cash', 'card', 'unpaid']).optional(),
  }),
  params: z.object({ id: objectId }),
});

const paymentStatusSchema = z.object({
  body: z.object({
    isPaid: z.boolean(),
    paymentMethod: z.enum(['cash', 'card', 'unpaid']).optional(),
  }),
  params: z.object({ id: objectId }),
});

module.exports = {
  createAppointmentSchema,
  walkInSchema,
  lookupByPhoneSchema,
  cancelByPhoneSchema,
  statusChangeSchema,
  paymentStatusSchema,
};
