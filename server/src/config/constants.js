const PERMISSIONS = Object.freeze({
  APPOINTMENTS_VIEW_ALL: 'appointments:view_all',
  APPOINTMENTS_MANAGE: 'appointments:manage',
  WALKINS_CREATE: 'walkins:create',

  SCHEDULE_MANAGE: 'schedule:manage',

  CUSTOMERS_VIEW: 'customers:view',

  STAFF_MANAGE: 'staff:manage',

  SERVICES_MANAGE: 'services:manage',
  CATEGORIES_MANAGE: 'categories:manage',

  PRODUCTS_MANAGE: 'products:manage',
  SUPPLIERS_MANAGE: 'suppliers:manage',
  PURCHASE_ORDERS_MANAGE: 'purchase_orders:manage',

  TAXES_MANAGE: 'taxes:manage',
  LOCATIONS_MANAGE: 'locations:manage',
  PAYMENTS_TAKE_CASH: 'payments:take_cash',

  REPORTS_VIEW: 'reports:view',

  SETTINGS_MANAGE: 'settings:manage',
  WHATSAPP_TEMPLATES_MANAGE: 'whatsapp_templates:manage',
  WHATSAPP_INBOX: 'whatsapp:inbox',
  WHATSAPP_SEND: 'whatsapp:send',
  STAFF_BROADCAST: 'staff:broadcast',
  NOTIFICATIONS_MANAGE: 'notifications:manage',
  AUDIT_LOGS_VIEW: 'audit_logs:view',
  BACKUPS_MANAGE: 'backups:manage',
});

const ALL_PERMISSIONS = Object.values(PERMISSIONS);

// Only the admin signs in. Customers book without an account, and barbers
// are profiles on the Barbers page.
const DEFAULT_ROLES = [{ name: 'admin', permissions: ALL_PERMISSIONS }];

const APPOINTMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  REJECTED: 'rejected',
  CANCELED: 'canceled',
  COMPLETED: 'completed',
  NO_SHOW: 'no_show',
});

const APPOINTMENT_SOURCE = Object.freeze({
  ONLINE: 'online',
  WALK_IN: 'walk_in',
  ADMIN: 'admin',
});

// Moments that send a WhatsApp template automatically. An event does nothing
// until a template with an approved Meta name is assigned to it.
const WHATSAPP_EVENTS = Object.freeze([
  'appointment_confirmed',
  'appointment_rejected',
  'appointment_canceled',
  'appointment_rescheduled',
  'appointment_reminder',
  'account_approved',
  'account_rejected',
  'new_booking_alert',
]);

const PAYMENT_METHOD = Object.freeze({
  CASH: 'cash',
  CARD: 'card',
  UNPAID: 'unpaid',
});

const PURCHASE_ORDER_STATUS = Object.freeze({
  DRAFT: 'draft',
  ORDERED: 'ordered',
  RECEIVED: 'received',
  CANCELED: 'canceled',
});

module.exports = {
  PERMISSIONS,
  ALL_PERMISSIONS,
  DEFAULT_ROLES,
  APPOINTMENT_STATUS,
  APPOINTMENT_SOURCE,
  WHATSAPP_EVENTS,
  PAYMENT_METHOD,
  PURCHASE_ORDER_STATUS,
};
