const mongoose = require('mongoose');

// "host/database" of the open connection, without credentials, so one-off
// scripts show which database they are about to change.
function describeDatabase() {
  const { host, port, name } = mongoose.connection;
  const local = ['127.0.0.1', 'localhost', '::1'].includes(host);
  return `${host}${port ? `:${port}` : ''}/${name}${local ? '  (THIS PC, not the live site)' : ''}`;
}

module.exports = describeDatabase;
