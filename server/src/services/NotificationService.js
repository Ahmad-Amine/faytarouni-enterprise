const { notificationRepository } = require('../repositories');
const { getIO } = require('../socket');

async function notifyAdmins(type, message, link = '', userId = null) {
  const notif = await notificationRepository.create({ audience: 'admin', type, message, link, user: userId });
  const io = getIO();
  if (io) io.to('admins').emit('notification', notif);
  return notif;
}

module.exports = { notifyAdmins };
