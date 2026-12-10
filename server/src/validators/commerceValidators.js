const { z } = require('zod');

const taxSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'Name is required.'),
    rate: z.number().min(0).max(100),
    isActive: z.boolean().optional(),
    appliesToProducts: z.boolean().optional(),
    appliesToServices: z.boolean().optional(),
  }),
});

const locationSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'Name is required.'),
    address: z.string().optional(),
    phone: z.string().optional(),
    timezone: z.string().optional(),
    isActive: z.boolean().optional(),
  }),
});

module.exports = { taxSchema, locationSchema };
