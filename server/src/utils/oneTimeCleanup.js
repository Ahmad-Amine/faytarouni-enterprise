const { Settings } = require('../models/System');
const logger = require('./logger');
const { resetTestData } = require('./resetTestData');
const { removeCustomerAccounts } = require('./removeCustomerAccounts');

// Runs once per database, on the first start after it was added (requested
// on 2026-12-11 to clear the data made while testing): deletes test bookings,
// chats, sales and logs, and the old customer accounts. The flag is claimed
// before anything is deleted, so it can never run a second time, even if two
// instances start together. A new database gets the flag from the seed.
async function runOneTimeCleanup() {
  try {
    const claimed = await Settings.findOneAndUpdate(
      { singleton: 'main', testDataClearedAt: null },
      { $set: { testDataClearedAt: new Date() } }
    );
    if (!claimed) return;

    const accounts = await removeCustomerAccounts({ confirm: true });
    const data = await resetTestData({ confirm: true });
    logger.info('[cleanup] one-time test data cleanup finished', { accounts, data });
  } catch (err) {
    logger.error('[cleanup] one-time test data cleanup failed', { error: err.message });
  }
}

module.exports = { runOneTimeCleanup };
