const mongoose = require('mongoose');
const catchAsync = require('../utils/catchAsync');
const ApiResponse = require('../utils/ApiResponse');
const ApiError = require('../utils/ApiError');
const bookingService = require('../services/BookingService');
const whatsappService = require('../services/WhatsAppService');
const auditService = require('../services/AuditService');
const { appointmentRepository, barberRepository, businessHoursRepository, holidayRepository } = require('../repositories');
const { APPOINTMENT_SOURCE, APPOINTMENT_STATUS } = require('../config/constants');
const { normalizePhone } = require('../utils/phone');
const { buildMeta, escapeRegExp } = require('../utils/queryHelper');
const { getShopClock } = require('../utils/shopClock');

// Only the admin signs in, so the admin sees and manages every appointment.

exports.create = catchAsync(async (req, res) => {
  const appointment = await bookingService.createAppointment({ ...req.body, source: APPOINTMENT_SOURCE.ONLINE });
  return new ApiResponse(201, appointment, 'Appointment booked.').send(res);
});

exports.createWalkIn = catchAsync(async (req, res) => {
  const appointment = await bookingService.createAppointment(
    { ...req.body, source: APPOINTMENT_SOURCE.WALK_IN },
    req.user
  );
  return new ApiResponse(201, appointment, 'Walk-in booked.').send(res);
});

const UPCOMING = [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED];

// What "My bookings" may show: no notes, prices beyond the total, or staff details.
function publicBooking(appointment) {
  return {
    _id: appointment._id,
    date: appointment.date,
    startTime: appointment.startTime,
    endTime: appointment.endTime,
    status: appointment.status,
    customerName: appointment.customerName,
    total: appointment.total,
    services: (appointment.services || []).map((s) => ({ name: s.name, durationMinutes: s.durationMinutes })),
    barber: appointment.barber ? { _id: appointment.barber._id, name: appointment.barber.name, nameAr: appointment.barber.nameAr } : null,
  };
}

async function upcomingFor(phone) {
  const clock = await getShopClock();
  const appointments = await appointmentRepository.model
    .find({ customerPhone: normalizePhone(phone), status: { $in: UPCOMING }, date: { $gte: bookingService.normalizeDay(clock.date) } })
    .sort({ date: 1, startTime: 1 })
    .limit(50)
    .populate('barber', 'name nameAr');
  return appointments.filter((a) => !bookingService.isPastSlot(a.date.toISOString(), a.startTime, clock));
}

exports.lookupByPhone = catchAsync(async (req, res) => {
  const appointments = await upcomingFor(req.body.phone);
  return new ApiResponse(200, appointments.map(publicBooking)).send(res);
});

// The same answer for a wrong id and a wrong phone, so ids can't be probed.
exports.cancelByPhone = catchAsync(async (req, res, next) => {
  const upcoming = await upcomingFor(req.body.phone);
  if (!upcoming.some((a) => String(a._id) === req.params.id)) {
    return next(ApiError.notFound('No upcoming booking with this phone number was found.'));
  }
  const updated = await bookingService.cancelByCustomer(req.params.id, req);
  return new ApiResponse(200, publicBooking(updated), 'Appointment canceled.').send(res);
});

exports.changeStatus = catchAsync(async (req, res) => {
  const { status, adminNote, paymentMethod } = req.body;
  const updated = await bookingService.changeStatus(req.params.id, status, req.user, req, { adminNote, paymentMethod });
  return new ApiResponse(200, updated, `Appointment marked ${status}.`).send(res);
});

exports.sendWhatsApp = catchAsync(async (req, res, next) => {
  const appointment = await appointmentRepository.findById(req.params.id);
  if (!appointment) return next(ApiError.notFound('Appointment not found.'));

  const message = await whatsappService.sendToPhone(
    { phone: appointment.customerPhone, name: appointment.customerName },
    req.body,
    req.user
  );
  await auditService.log(req, {
    actor: req.user,
    action: 'whatsapp.message_sent',
    entityType: 'Appointment',
    entityId: appointment._id,
    changes: { type: message.type, status: message.status },
  });
  return new ApiResponse(201, message).send(res);
});

exports.setPaymentStatus = catchAsync(async (req, res) => {
  const { isPaid, paymentMethod } = req.body;
  const updated = await bookingService.setPaymentStatus(req.params.id, isPaid, req.user, req, { paymentMethod });
  return new ApiResponse(200, updated, `Appointment marked ${isPaid ? 'paid' : 'unpaid'}.`).send(res);
});

exports.adminList = catchAsync(async (req, res) => {
  const filter = {};
  if (req.query.date) filter.date = bookingService.normalizeDay(req.query.date);
  if (req.query.status) filter.status = req.query.status;
  if (mongoose.Types.ObjectId.isValid(req.query.barberId)) filter.barber = req.query.barberId;

  const { items, meta } = await appointmentRepository.paginate(filter, req.query, {
    populate: [{ path: 'barber', select: 'name photoUrl' }],
    defaultSort: 'startTime',
    searchableFields: ['customerName', 'customerPhone'],
  });
  return new ApiResponse(200, items, 'OK', meta).send(res);
});

// Customers have no accounts: one row per phone number that has booked.
exports.customers = catchAsync(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const search = String(req.query.search || '').trim().slice(0, 80);

  const match = { customerPhone: { $nin: [null, ''] } };
  if (search) {
    const pattern = new RegExp(escapeRegExp(search), 'i');
    match.$or = [{ customerName: pattern }, { customerPhone: pattern }];
  }

  const [result] = await appointmentRepository.model.aggregate([
    { $match: match },
    { $sort: { date: -1, startTime: -1 } },
    {
      $group: {
        _id: '$customerPhone',
        name: { $first: '$customerName' },
        bookings: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', APPOINTMENT_STATUS.COMPLETED] }, 1, 0] } },
        canceled: { $sum: { $cond: [{ $in: ['$status', [APPOINTMENT_STATUS.CANCELED, APPOINTMENT_STATUS.NO_SHOW]] }, 1, 0] } },
        lastBooking: { $first: '$date' },
        totalSpent: { $sum: { $cond: [{ $eq: ['$status', APPOINTMENT_STATUS.COMPLETED] }, '$total', 0] } },
      },
    },
    { $sort: { lastBooking: -1 } },
    { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: 'count' }] } },
  ]);

  const total = result.total[0]?.count || 0;
  const items = result.items.map(({ _id, ...rest }) => ({ phone: _id, ...rest }));
  return new ApiResponse(200, items, 'OK', buildMeta({ page, limit, total })).send(res);
});

exports.calendarOverview = catchAsync(async (req, res, next) => {
  const { month } = req.query;
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return next(ApiError.badRequest('month is required as YYYY-MM.'));
  const start = new Date(`${month}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);

  const days = await appointmentRepository.monthOverview(start, end, {});
  return new ApiResponse(200, days).send(res);
});

exports.monthAvailabilityOverview = catchAsync(async (req, res, next) => {
  const { month } = req.query;
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return next(ApiError.badRequest('month is required as YYYY-MM.'));

  const start = new Date(`${month}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);

  const holidays = await holidayRepository.find({ date: { $gte: start, $lt: end } });
  const holidayDates = new Set(holidays.map((h) => h.date.toISOString().slice(0, 10)));
  const openDays = await businessHoursRepository.find({ isOpen: true });
  const openWeekdays = new Set(openDays.map((d) => d.dayOfWeek));

  const days = [];
  const cursor = new Date(start);
  while (cursor < end) {
    const iso = cursor.toISOString().slice(0, 10);
    if (openWeekdays.has(cursor.getUTCDay()) && !holidayDates.has(iso)) days.push(iso);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return new ApiResponse(200, { days }).send(res);
});

// ?serviceIds=a,b,c — limits availability to barbers who offer every one.
function parseServiceIds(query) {
  if (!query.serviceIds) return [];
  return String(query.serviceIds)
    .split(',')
    .map((id) => id.trim())
    .filter((id) => mongoose.Types.ObjectId.isValid(id));
}

function overlapsAny(appointments, startMins, endMins) {
  return appointments.some((a) => {
    const aStart = bookingService.timeToMinutes(a.startTime);
    const aEnd = bookingService.timeToMinutes(a.endTime);
    return startMins < aEnd && aStart < endMins;
  });
}

exports.daySlots = catchAsync(async (req, res, next) => {
  const day = bookingService.normalizeDay(req.params.date);
  if (Number.isNaN(day.getTime())) return next(ApiError.badRequest('Invalid date.'));

  const holiday = await holidayRepository.findOne({ date: day });
  if (holiday) return new ApiResponse(200, { date: req.params.date, slots: [] }).send(res);

  const hours = await businessHoursRepository.findOne({ dayOfWeek: day.getUTCDay() });
  if (!hours || !hours.isOpen) return new ApiResponse(200, { date: req.params.date, slots: [] }).send(res);

  const duration = Number(req.query.duration) > 0 ? Number(req.query.duration) : hours.slotIntervalMinutes || 30;

  const serviceIds = parseServiceIds(req.query);
  // ?barberId= limits the slots to one barber (booking from a barber's profile).
  const barberFilter = { isActive: true };
  if (req.query.barberId && mongoose.Types.ObjectId.isValid(req.query.barberId)) barberFilter._id = req.query.barberId;
  const allBarbers = await barberRepository.find(barberFilter);
  const workingBarbers = allBarbers.filter(
    (b) => !bookingService.isBarberOnHoliday(b, day) && bookingService.barberOffersServices(b, serviceIds)
  );

  const busyByBarber = new Map();
  await Promise.all(
    workingBarbers.map(async (b) => {
      const appts = await appointmentRepository.findForBarberDay(b._id, day);
      busyByBarber.set(b._id.toString(), appts);
    })
  );

  const isBarberFreeFor = (barber, startMins, endMins) =>
    !bookingService.isBarberOnBreak(barber, day, startMins, endMins) &&
    !overlapsAny(busyByBarber.get(barber._id.toString()) || [], startMins, endMins);

  const clock = await getShopClock();
  const slots = [];
  let cursor = bookingService.timeToMinutes(hours.openTime);
  const close = bookingService.timeToMinutes(hours.closeTime);

  while (cursor < close) {
    const time = bookingService.minutesToTime(cursor);
    const slotEnd = cursor + duration;
    const fitsBeforeClose = slotEnd <= close;
    const inBreak = hours.breaks.some(
      (b) => cursor < bookingService.timeToMinutes(b.end) && bookingService.timeToMinutes(b.start) < slotEnd
    );
    if (fitsBeforeClose && !inBreak && !bookingService.isPastSlot(req.params.date, time, clock)) {
      const freeBarbers = workingBarbers.filter((b) => isBarberFreeFor(b, cursor, slotEnd));
      slots.push({ time, isFullyBooked: freeBarbers.length === 0 });
    }
    cursor += hours.slotIntervalMinutes || 30;
  }

  return new ApiResponse(200, { date: req.params.date, slots }).send(res);
});

exports.availableBarbers = catchAsync(async (req, res, next) => {
  const day = bookingService.normalizeDay(req.params.date);
  const { time } = req.params;
  if (Number.isNaN(day.getTime())) return next(ApiError.badRequest('Invalid date.'));

  const hours = await businessHoursRepository.findOne({ dayOfWeek: day.getUTCDay() });
  const duration = Number(req.query.duration) > 0 ? Number(req.query.duration) : hours?.slotIntervalMinutes || 30;

  const serviceIds = parseServiceIds(req.query);
  const allBarbers = (await barberRepository.find({ isActive: true }, { sort: { order: 1 } })).filter((b) =>
    bookingService.barberOffersServices(b, serviceIds)
  );
  const timeMins = bookingService.timeToMinutes(time);
  const endMins = timeMins + duration;

  const barbers = await Promise.all(
    allBarbers.map(async (b) => {
      const onHoliday = bookingService.isBarberOnHoliday(b, day);
      const onBreak = !onHoliday && bookingService.isBarberOnBreak(b, day, timeMins, endMins);
      let isBooked = false;
      if (!onHoliday && !onBreak) {
        const appts = await appointmentRepository.findForBarberDay(b._id, day);
        isBooked = overlapsAny(appts, timeMins, endMins);
      }
      return {
        _id: b._id,
        name: b.name,
        nameAr: b.nameAr,
        photoUrl: b.photoUrl,
        bio: b.bio,
        bioAr: b.bioAr,
        isBooked,
        isOnHoliday: onHoliday,
        isOnBreak: onBreak,
      };
    })
  );

  return new ApiResponse(200, barbers).send(res);
});

exports.stats = catchAsync(async (req, res) => {
  const breakdown = await appointmentRepository.statusBreakdown();
  return new ApiResponse(200, breakdown).send(res);
});
