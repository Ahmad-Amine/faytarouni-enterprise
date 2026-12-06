const catchAsync = require('../utils/catchAsync');
const ApiResponse = require('../utils/ApiResponse');
const pushService = require('../services/PushService');

const serialize = (subscription) => subscription && { endpoint: subscription.endpoint, prefs: subscription.prefs };

exports.config = catchAsync(async (req, res) =>
  new ApiResponse(200, { enabled: pushService.isConfigured(), publicKey: pushService.publicKey() }).send(res)
);

exports.current = catchAsync(async (req, res) => {
  const subscription = await pushService.findSubscription(req.user, req.query.endpoint);
  return new ApiResponse(200, serialize(subscription)).send(res);
});

exports.save = catchAsync(async (req, res) => {
  const subscription = await pushService.saveSubscription(req.user, {
    ...req.body,
    userAgent: req.get('user-agent') || '',
  });
  return new ApiResponse(200, serialize(subscription), 'Phone notifications saved.').send(res);
});

exports.remove = catchAsync(async (req, res) => {
  await pushService.removeSubscription(req.user, req.body.endpoint);
  return new ApiResponse(200, null, 'Phone notifications turned off on this device.').send(res);
});

exports.test = catchAsync(async (req, res) => {
  const result = await pushService.sendTest(req.user);
  return new ApiResponse(200, result).send(res);
});
