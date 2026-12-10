const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const hpp = require('hpp');
const env = require('../config/env');
const clientIp = require('../utils/clientIp');

function applySecurity(app) {
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    req.clientIp = clientIp(req);
    next();
  });
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
          'img-src': ["'self'", 'data:', 'blob:'],
        },
      },
    })
  );
  app.use(mongoSanitize());
  app.use(hpp());
}

const globalLimiter = rateLimit({
  windowMs: env.rateLimit.windowMinutes * 60 * 1000,
  max: env.rateLimit.max,
  keyGenerator: (req) => req.clientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => req.clientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Please try again later.' },
});

// Bookings need no account, so each visitor gets a small hourly allowance.
const bookingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => req.clientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many bookings from this device. Please try again later or contact the shop.' },
});

module.exports = { applySecurity, globalLimiter, authLimiter, bookingLimiter };
