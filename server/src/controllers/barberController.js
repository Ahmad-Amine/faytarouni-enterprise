const catchAsync = require('../utils/catchAsync');
const ApiResponse = require('../utils/ApiResponse');
const ApiError = require('../utils/ApiError');
const Barber = require('../models/Barber');
const { barberRepository, appointmentRepository } = require('../repositories');
const { getShopClock } = require('../utils/shopClock');

// Public pages only show the services the admin assigned to the barber that
// are still active; inactive services drop out of the populated list.
const PUBLIC_SERVICES_POPULATE = { path: 'services', match: { isActive: true } };
// The barber's WhatsApp number is only for staff broadcasts.
const PRIVATE_FIELDS = '-phone -user';

exports.listPublic = catchAsync(async (req, res) => {
  const barbers = await Barber.find({ isActive: true }).select(PRIVATE_FIELDS).sort({ order: 1 }).populate(PUBLIC_SERVICES_POPULATE);
  return new ApiResponse(200, barbers).send(res);
});

exports.getPublicProfile = catchAsync(async (req, res, next) => {
  const barber = await Barber.findOne({ _id: req.params.id, isActive: true }).select(PRIVATE_FIELDS).populate(PUBLIC_SERVICES_POPULATE);
  if (!barber) return next(ApiError.notFound('Barber not found.'));
  return new ApiResponse(200, barber).send(res);
});

exports.list = catchAsync(async (req, res) => {
  const { items, meta } = await barberRepository.paginate({}, req.query, {
    searchableFields: ['name'],
    populate: 'services',
  });
  return new ApiResponse(200, items, 'OK', meta).send(res);
});

exports.create = catchAsync(async (req, res) => {
  const barber = await barberRepository.create(req.body);
  return new ApiResponse(201, barber, 'Barber added.').send(res);
});

exports.update = catchAsync(async (req, res, next) => {
  const barber = await barberRepository.updateById(req.params.id, req.body);
  if (!barber) return next(ApiError.notFound('Barber not found.'));
  return new ApiResponse(200, barber, 'Barber updated.').send(res);
});

exports.remove = catchAsync(async (req, res, next) => {
  const today = new Date(`${(await getShopClock()).date}T00:00:00.000Z`);
  const upcoming = await appointmentRepository.count({
    barber: req.params.id,
    status: { $in: ['pending', 'confirmed'] },
    date: { $gte: today },
  });
  if (upcoming > 0) return next(ApiError.badRequest('This barber has upcoming appointments. Deactivate instead.'));

  const barber = await barberRepository.deleteById(req.params.id);
  if (!barber) return next(ApiError.notFound('Barber not found.'));
  return new ApiResponse(200, null, 'Barber removed.').send(res);
});
