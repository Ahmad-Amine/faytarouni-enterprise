const {
  appointmentRepository,
  barberRepository,
  serviceRepository,
  businessHoursRepository,
  holidayRepository,
  taxRepository,
  settingsRepository,
} = require('../repositories');
const ApiError = require('../utils/ApiError');
const { APPOINTMENT_STATUS, APPOINTMENT_SOURCE } = require('../config/constants');
const notificationService = require('./NotificationService');
const whatsappService = require('./WhatsAppService');
const pushService = require('./PushService');
const auditService = require('./AuditService');
const { withBookingMutex } = require('../utils/bookingMutex');
const { normalizePhone } = require('../utils/phone');
const { formatTime, getTimeFormat } = require('../utils/timeFormat');
const { getShopClock } = require('../utils/shopClock');

function normalizeDay(dateInput) {
  if (dateInput instanceof Date) {
    return new Date(Date.UTC(dateInput.getUTCFullYear(), dateInput.getUTCMonth(), dateInput.getUTCDate()));
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateInput));
  if (match) {
    const [, y, m, d] = match;
    return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  }
  const parsed = new Date(dateInput);
  return new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()));
}

// `clock` is the shop's current date and time from getShopClock().
function isPastSlot(dateInput, startTime, clock) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(dateInput));
  const dateStr = match ? match[1] : clock.date;
  if (dateStr < clock.date) return true;
  if (dateStr > clock.date) return false;
  return timeToMinutes(startTime) < clock.minutes;
}

function formatCalendarDate(date) {
  return date.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}


function timeToMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(mins) {
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function isBarberOnHoliday(barber, day) {
  return (barber.holidays || []).some((h) => normalizeDay(h).getTime() === day.getTime());
}

// A barber can only be booked for services the admin ticked on their
// profile. barber.services may hold ids or populated Service documents.
function barberOffersServices(barber, serviceIds = []) {
  const offered = new Set((barber.services || []).map((s) => String(s?._id || s)));
  return serviceIds.every((id) => offered.has(String(id)));
}

function barberBreaksForDay(barber, day) {
  const dayOfWeek = day.getUTCDay();
  return (barber.breaks || []).filter((b) => b.dayOfWeek === null || b.dayOfWeek === undefined || b.dayOfWeek === dayOfWeek);
}

function isBarberOnBreak(barber, day, startMins, endMins) {
  return barberBreaksForDay(barber, day).some(
    (b) => startMins < timeToMinutes(b.end) && timeToMinutes(b.start) < endMins
  );
}

async function assertWithinBusinessHours(date, startTime, endTime, locationId) {
  const holiday = await holidayRepository.findOne({ date, location: locationId || null });
  if (holiday) throw ApiError.badRequest('The shop is closed on this date.');

  const dayOfWeek = date.getUTCDay();
  const hours = await businessHoursRepository.findOne({ dayOfWeek, location: locationId || null });
  if (!hours || !hours.isOpen) throw ApiError.badRequest('The shop is closed on this day of the week.');

  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (startMin < timeToMinutes(hours.openTime) || endMin > timeToMinutes(hours.closeTime)) {
    throw ApiError.badRequest('Selected time is outside business hours.');
  }

  for (const brk of hours.breaks) {
    const brkStart = timeToMinutes(brk.start);
    const brkEnd = timeToMinutes(brk.end);
    if (startMin < brkEnd && endMin > brkStart) {
      throw ApiError.badRequest('Selected time overlaps a break period.');
    }
  }
}

async function computeTotals({ services }) {
  const subtotal = services.reduce((sum, s) => sum + s.price, 0);
  const activeTaxes = await taxRepository.find({ isActive: true, appliesToServices: true });
  const taxRate = activeTaxes.reduce((sum, t) => sum + t.rate, 0);
  const tax = Number(((subtotal * taxRate) / 100).toFixed(2));
  const total = Number((subtotal + tax).toFixed(2));
  return { subtotal, discount: 0, tax, total };
}

// Customers book without an account (source online); the admin adds walk-ins.
async function createAppointment(input, actorUser = null) {
  const { barberId, serviceIds, date, startTime, customerName, customerPhone, source, locationId } = input;
  const appointmentSource = source || APPOINTMENT_SOURCE.ONLINE;
  const resolvedCustomerName = customerName;
  const resolvedCustomerPhone = normalizePhone(customerPhone);

  const barber = await barberRepository.findById(barberId);
  if (!barber || !barber.isActive) throw ApiError.notFound('Selected barber is not available.');

  const day = normalizeDay(date);
  const lockKey = `barber:${barberId}:day:${day.toISOString().slice(0, 10)}`;

  if (isBarberOnHoliday(barber, day)) {
    throw ApiError.badRequest('This barber is not available on the selected date.');
  }

  if (isPastSlot(date, startTime, await getShopClock())) {
    throw ApiError.badRequest('That time has already passed.');
  }

  const services = await serviceRepository.find({ _id: { $in: serviceIds }, isActive: true });
  if (services.length !== serviceIds.length) throw ApiError.badRequest('One or more services are unavailable.');
  if (!barberOffersServices(barber, serviceIds)) {
    throw ApiError.badRequest('This barber does not offer one or more of the selected services.');
  }

  const totalDuration = services.reduce((sum, s) => sum + s.durationMinutes, 0);
  const endTime = minutesToTime(timeToMinutes(startTime) + totalDuration);

  await assertWithinBusinessHours(day, startTime, endTime, locationId);
  if (isBarberOnBreak(barber, day, timeToMinutes(startTime), timeToMinutes(endTime))) {
    throw ApiError.badRequest('This barber is on a break during part of that time.');
  }
  const totals = await computeTotals({ services });

  const appointment = await withBookingMutex(lockKey, async () => {
    const overlap = await appointmentRepository.findOverlapping(barberId, day, startTime, endTime);
    if (overlap) throw ApiError.conflict('This barber is already booked for part of that time.');

    return appointmentRepository.create({
      customerName: resolvedCustomerName,
      customerPhone: resolvedCustomerPhone,
      barber: barberId,
      location: locationId || null,
      date: day,
      startTime,
      endTime,
      services: services.map((s) => ({
        service: s._id,
        name: s.name,
        price: s.price,
        durationMinutes: s.durationMinutes,
      })),
      subtotal: totals.subtotal,
      discount: totals.discount,
      tax: totals.tax,
      total: totals.total,
      source: appointmentSource,
      createdByAdmin: appointmentSource !== APPOINTMENT_SOURCE.ONLINE ? actorUser?._id : null,
    });
  });

  const timeFormat = await getTimeFormat();
  const displayStartTime = formatTime(startTime, timeFormat);

  await notificationService.notifyAdmins(
    'new_appointment',
    `New appointment: ${resolvedCustomerName} booked ${barber.name} on ${formatCalendarDate(day)} at ${displayStartTime}.`,
    `/admin/appointments?date=${day.toISOString().slice(0, 10)}`
  );

  // The admin entered walk-ins themselves, so only online bookings alert the shop.
  if (appointmentSource === APPOINTMENT_SOURCE.ONLINE) {
    pushService.notifyAppointment('newBooking', {
      title: 'New booking',
      body: `${resolvedCustomerName}\n${formatCalendarDate(day)} at ${displayStartTime}\nwith ${barber.name}`,
      url: `/admin/appointments?date=${day.toISOString().slice(0, 10)}`,
    });
    whatsappService
      .notifyShop('new_booking_alert', {
        name: resolvedCustomerName,
        date: formatCalendarDate(day),
        time: displayStartTime,
        barberName: barber.name,
      })
      .catch(() => {});
  }

  return appointment;
}

// The admin is told about changes a customer made from "My bookings"; their
// own changes already show in the dashboard.
async function pushCustomerChange(title, appointment, barber) {
  const timeFormat = await getTimeFormat();
  const day = normalizeDay(appointment.date);
  await pushService.notifyAppointment('bookingChanged', {
    title,
    body: `${appointment.customerName}\n${formatCalendarDate(day)} at ${formatTime(appointment.startTime, timeFormat)}${barber?.name ? `\nwith ${barber.name}` : ''}`,
    url: `/admin/appointments?date=${day.toISOString().slice(0, 10)}`,
  });
}

// Customers already know about changes they made themselves. Not awaited by
// callers: a slow or failed WhatsApp send must not hold up the booking.
async function notifyAppointmentWhatsApp(event, appointment, barberName, { byCustomer = false } = {}) {
  if (byCustomer) return;

  const timeFormat = await getTimeFormat();
  await whatsappService.notifyEvent(event, {
    phone: appointment.customerPhone,
    name: appointment.customerName,
    vars: {
      name: appointment.customerName,
      date: formatCalendarDate(appointment.date),
      time: formatTime(appointment.startTime, timeFormat),
      barberName: barberName || '',
    },
  });
}

const STATUS_WHATSAPP_EVENTS = {
  [APPOINTMENT_STATUS.CONFIRMED]: 'appointment_confirmed',
  [APPOINTMENT_STATUS.REJECTED]: 'appointment_rejected',
  [APPOINTMENT_STATUS.CANCELED]: 'appointment_canceled',
};

async function changeStatus(appointmentId, status, actorUser, req, extra = {}) {
  const appointment = await appointmentRepository.findById(appointmentId, { populate: 'barber' });
  if (!appointment) throw ApiError.notFound('Appointment not found.');

  const previousStatus = appointment.status;
  appointment.status = status;
  if (extra.adminNote !== undefined) appointment.adminNote = extra.adminNote;
  if (extra.cancellationReason !== undefined) appointment.cancellationReason = extra.cancellationReason;
  if (extra.paymentMethod !== undefined) appointment.paymentMethod = extra.paymentMethod;
  if (status === APPOINTMENT_STATUS.COMPLETED) {
    appointment.isPaid = true;
    if (!appointment.paymentMethod || appointment.paymentMethod === 'unpaid') {
      appointment.paymentMethod = extra.paymentMethod || 'cash';
    }
  } else if ([APPOINTMENT_STATUS.CANCELED, APPOINTMENT_STATUS.REJECTED, APPOINTMENT_STATUS.NO_SHOW].includes(status)) {
    appointment.isPaid = false;
  }
  await appointment.save();

  await auditService.log(req, {
    actor: actorUser,
    action: 'appointment.status_changed',
    entityType: 'Appointment',
    entityId: appointment._id,
    changes: { from: previousStatus, to: status },
  });

  const changed = previousStatus !== status;
  const byCustomer = Boolean(extra.byCustomer);

  if (status === APPOINTMENT_STATUS.CANCELED && changed && byCustomer) {
    const timeFormat = await getTimeFormat();
    await notificationService
      .notifyAdmins(
        'appointment_canceled',
        `${appointment.customerName} canceled their booking on ${formatCalendarDate(appointment.date)} at ${formatTime(appointment.startTime, timeFormat)}.`,
        `/admin/appointments?date=${normalizeDay(appointment.date).toISOString().slice(0, 10)}`
      )
      .catch(() => {});
    pushCustomerChange('Booking canceled', appointment, appointment.barber).catch(() => {});
  }

  if (STATUS_WHATSAPP_EVENTS[status] && changed) {
    notifyAppointmentWhatsApp(STATUS_WHATSAPP_EVENTS[status], appointment, appointment.barber?.name, { byCustomer }).catch(() => {});
  }

  // Customers have no account, so visits are counted by phone number.
  if (status === APPOINTMENT_STATUS.COMPLETED && changed && appointment.customerPhone) {
    const settings = await settingsRepository.findOne({ singleton: 'main' });
    const threshold = settings?.loyaltyAppointmentThreshold || 0;
    if (threshold > 0) {
      const visits = await appointmentRepository.count({ customerPhone: appointment.customerPhone, status: APPOINTMENT_STATUS.COMPLETED });
      if (visits % threshold === 0) {
        await notificationService
          .notifyAdmins(
            'loyalty_gift',
            `${appointment.customerName} just completed ${visits} appointments — consider sending them a loyalty gift!`,
            `/admin/customers?search=${encodeURIComponent(appointment.customerPhone)}`
          )
          .catch(() => {});
      }
    }
  }

  return appointment;
}

async function setPaymentStatus(appointmentId, isPaid, actorUser, req, extra = {}) {
  const appointment = await appointmentRepository.findById(appointmentId, { populate: 'barber' });
  if (!appointment) throw ApiError.notFound('Appointment not found.');

  const previousIsPaid = appointment.isPaid;
  appointment.isPaid = isPaid;
  if (isPaid && extra.paymentMethod !== undefined) appointment.paymentMethod = extra.paymentMethod;
  if (isPaid && (!appointment.paymentMethod || appointment.paymentMethod === 'unpaid')) {
    appointment.paymentMethod = extra.paymentMethod || 'cash';
  }
  if (!isPaid) appointment.paymentMethod = 'unpaid';
  await appointment.save();

  await auditService.log(req, {
    actor: actorUser,
    action: 'appointment.payment_status_changed',
    entityType: 'Appointment',
    entityId: appointment._id,
    changes: { from: previousIsPaid, to: isPaid },
  });

  return appointment;
}

// From "My bookings": the customer is identified by their phone number only.
async function cancelByCustomer(appointmentId, req) {
  return changeStatus(appointmentId, APPOINTMENT_STATUS.CANCELED, null, req, {
    cancellationReason: 'Canceled by the customer online.',
    byCustomer: true,
  });
}

module.exports = {
  createAppointment,
  changeStatus,
  setPaymentStatus,
  cancelByCustomer,
  normalizeDay,
  timeToMinutes,
  minutesToTime,
  isBarberOnHoliday,
  isBarberOnBreak,
  barberOffersServices,
  isPastSlot,
  formatCalendarDate,
};
