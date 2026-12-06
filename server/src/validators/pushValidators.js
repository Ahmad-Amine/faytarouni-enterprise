const { z } = require('zod');

const prefsSchema = z
  .object({
    newBooking: z.boolean(),
    bookingChanged: z.boolean(),
    onlyMine: z.boolean(),
  })
  .partial()
  .strict();

const endpoint = z.string().trim().url().max(1000).refine((url) => url.startsWith('https://'), 'Invalid endpoint.');

const saveSubscriptionSchema = z.object({
  body: z.object({
    subscription: z.object({
      endpoint,
      keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
    }),
    prefs: prefsSchema.optional(),
  }),
});

const endpointQuerySchema = z.object({ query: z.object({ endpoint }) });
const endpointBodySchema = z.object({ body: z.object({ endpoint }) });

module.exports = { saveSubscriptionSchema, endpointQuerySchema, endpointBodySchema };
