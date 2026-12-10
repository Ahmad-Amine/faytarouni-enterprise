const { userRepository } = require('../repositories');
const RefreshToken = require('../models/RefreshToken');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} = require('../utils/tokens');
const { hashToken } = require('../utils/crypto');
const auditService = require('./AuditService');
const { durationToMs } = require('../utils/duration');

function isAdmin(user) {
  return user?.role?.name === 'admin';
}

function accessPayload(user) {
  return { sub: user._id.toString(), role: user.role.name, permissions: user.role.permissions };
}

async function issueSession(user, req) {
  const accessToken = signAccessToken(accessPayload(user));
  const refreshToken = signRefreshToken({ sub: user._id.toString() });

  await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    userAgent: req.headers['user-agent'] || '',
    ip: req.clientIp || req.ip,
    expiresAt: new Date(Date.now() + durationToMs(env.jwt.refreshExpiresIn, 30 * 24 * 60 * 60 * 1000)),
  });

  return { accessToken, refreshToken };
}

async function login(email, password, req) {
  const user = await userRepository.findByEmail(email, { withPassword: true });
  // Only the shop admin has an account that can sign in.
  if (!user || !isAdmin(user) || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Incorrect email or password.');
  }
  if (!user.isActive) throw ApiError.forbidden('This account has been deactivated.');

  const tokens = await issueSession(user, req);
  await auditService.log(req, { actor: user, action: 'auth.login', entityType: 'User', entityId: user._id });
  return { user, ...tokens };
}

async function refresh(rawToken, req) {
  if (!rawToken) throw ApiError.unauthorized('No refresh token provided.');

  let decoded;
  try {
    decoded = verifyRefreshToken(rawToken);
  } catch {
    throw ApiError.unauthorized('Invalid or expired refresh token.');
  }

  const tokenHash = hashToken(rawToken);
  const stored = await RefreshToken.findOne({ tokenHash });

  if (!stored || stored.revokedAt) {
    if (stored)
      await RefreshToken.updateMany({ user: stored.user, revokedAt: null }, { revokedAt: new Date() });
    throw ApiError.unauthorized('Refresh token has been revoked. Please sign in again.');
  }

  const user = await userRepository.findById(decoded.sub, { populate: 'role' });
  if (!user || !user.isActive || !isAdmin(user)) throw ApiError.unauthorized('Account not available.');

  const newAccessToken = signAccessToken(accessPayload(user));
  const newRefreshToken = signRefreshToken({ sub: user._id.toString() });
  const newHash = hashToken(newRefreshToken);

  stored.revokedAt = new Date();
  stored.replacedByHash = newHash;
  await stored.save();

  await RefreshToken.create({
    user: user._id,
    tokenHash: newHash,
    userAgent: req.headers['user-agent'] || '',
    ip: req.clientIp || req.ip,
    expiresAt: new Date(Date.now() + durationToMs(env.jwt.refreshExpiresIn, 30 * 24 * 60 * 60 * 1000)),
  });

  return { user, accessToken: newAccessToken, refreshToken: newRefreshToken };
}

async function logout(rawToken) {
  if (!rawToken) return;
  await RefreshToken.updateOne({ tokenHash: hashToken(rawToken) }, { revokedAt: new Date() });
}

async function logoutAllSessions(userId) {
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });
}

module.exports = {
  isAdmin,
  login,
  refresh,
  logout,
  logoutAllSessions,
};
