const BaseRepository = require('./BaseRepository');

const Role = require('../models/Role');
const Category = require('../models/Category');
const Service = require('../models/Service');
const Barber = require('../models/Barber');
const Location = require('../models/Location');
const { BusinessHours, Holiday } = require('../models/Schedule');
const { Supplier, Product } = require('../models/Inventory');
const PurchaseOrder = require('../models/PurchaseOrder');
const { Tax } = require('../models/Commerce');
const { Settings, WhatsAppTemplate, Notification, AuditLog } = require('../models/System');
const { WhatsAppConversation, WhatsAppMessage } = require('../models/WhatsApp');

module.exports = {
  userRepository: require('./UserRepository'),
  appointmentRepository: require('./AppointmentRepository'),
  roleRepository: new BaseRepository(Role),
  categoryRepository: new BaseRepository(Category),
  serviceRepository: new BaseRepository(Service),
  barberRepository: new BaseRepository(Barber),
  locationRepository: new BaseRepository(Location),
  businessHoursRepository: new BaseRepository(BusinessHours),
  holidayRepository: new BaseRepository(Holiday),
  supplierRepository: new BaseRepository(Supplier),
  productRepository: new BaseRepository(Product),
  productSaleRepository: require('./ProductSaleRepository'),
  purchaseOrderRepository: new BaseRepository(PurchaseOrder),
  taxRepository: new BaseRepository(Tax),
  settingsRepository: new BaseRepository(Settings),
  whatsAppTemplateRepository: new BaseRepository(WhatsAppTemplate),
  whatsAppConversationRepository: new BaseRepository(WhatsAppConversation),
  whatsAppMessageRepository: new BaseRepository(WhatsAppMessage),
  notificationRepository: new BaseRepository(Notification),
  auditLogRepository: new BaseRepository(AuditLog),
};
