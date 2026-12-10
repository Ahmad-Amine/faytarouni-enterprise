const BaseRepository = require('./BaseRepository');
const User = require('../models/User');

class UserRepository extends BaseRepository {
  constructor() {
    super(User);
  }

  findByEmail(email, { withPassword = false } = {}) {
    const query = this.model.findOne({ email: String(email).toLowerCase() }).populate('role');
    if (withPassword) query.select('+password');
    return query.exec();
  }
}

module.exports = new UserRepository();
