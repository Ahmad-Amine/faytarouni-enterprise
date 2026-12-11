const http = require('http');
const env = require('./config/env');
const connectDB = require('./config/db');
const app = require('./app');
const { initSocket } = require('./socket');
const scheduleJobs = require('./jobs');
const logger = require('./utils/logger');
const { runWhatsAppSetup } = require('./utils/whatsappSetup');
const { runOneTimeCleanup } = require('./utils/oneTimeCleanup');
const PushSubscription = require('./models/PushSubscription');

process.on('uncaughtException', (err) => {
  logger.error('UNCAUGHT EXCEPTION - shutting down...', { error: err.message, stack: err.stack });
  process.exit(1);
});

(async () => {
  await connectDB();
  await runWhatsAppSetup();
  await runOneTimeCleanup();
  // autoIndex is off in production, and the unique endpoint keeps one row per device.
  await PushSubscription.createIndexes().catch((err) => logger.error('[push] index build failed', { error: err.message }));

  const server = http.createServer(app);
  initSocket(server);
  scheduleJobs();

  server.listen(env.port, () => {
    logger.info(`[server] listening on port ${env.port} (${env.nodeEnv})`);
  });

  process.on('unhandledRejection', (err) => {
    logger.error('UNHANDLED REJECTION - shutting down...', { error: err.message });
    server.close(() => process.exit(1));
  });
})();
