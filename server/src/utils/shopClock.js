const { Settings } = require('../models/System');

function isValidTimeZone(timeZone) {
  if (!timeZone || typeof timeZone !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

// Today's date ("YYYY-MM-DD") and the minutes since midnight on the shop's
// wall clock. Appointment dates and "HH:MM" times are the shop's local time,
// while the server runs on UTC.
function clockIn(timeZone, at = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

async function getShopClock() {
  const settings = await Settings.findOne({ singleton: 'main' }).select('timezone').lean();
  return clockIn(isValidTimeZone(settings?.timezone) ? settings.timezone : 'UTC');
}

module.exports = { isValidTimeZone, clockIn, getShopClock };
