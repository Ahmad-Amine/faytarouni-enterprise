import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthInitialize } from './hooks/useAuth';
import { useSiteSettings } from './hooks/useSiteSettings';
import ErrorBoundary from './components/ErrorBoundary';
import ToastContainer from './components/ToastContainer';
import SplashIntro from './components/SplashIntro';
import WelcomeGuide from './components/WelcomeGuide';
import { Routes, Route } from 'react-router-dom';
import { RequireAuth, RequirePermission } from './components/RouteGuards';
import { PERMISSIONS } from './utils/permissions';

import CustomerLayout from './layouts/CustomerLayout';
import AdminLayout from './layouts/AdminLayout';

import Home from './pages/customer/Home';
import Booking from './pages/customer/Booking';
import Barbers from './pages/customer/Barbers';
import BarberProfile from './pages/customer/BarberProfile';
import Shop from './pages/customer/Shop';
import MyBookings from './pages/customer/MyBookings';
import Privacy from './pages/customer/Privacy';
import NotFound from './pages/customer/NotFound';

import AdminHome from './pages/admin/AdminHome';
import AdminAppointments from './pages/admin/AdminAppointments';
import WalkIns from './pages/admin/WalkIns';
import Schedule from './pages/admin/Schedule';
import Customers from './pages/admin/Customers';
import AdminBarbers from './pages/admin/Barbers';
import Catalog from './pages/admin/Catalog';
import Products from './pages/admin/Products';
import Suppliers from './pages/admin/Suppliers';
import PurchaseOrders from './pages/admin/PurchaseOrders';
import Taxes from './pages/admin/Taxes';
import Locations from './pages/admin/Locations';
import Reports from './pages/admin/Reports';
import Settings from './pages/admin/Settings';
import WhatsAppTemplates from './pages/admin/WhatsAppTemplates';
import WhatsAppInbox from './pages/admin/WhatsAppInbox';
import StaffBroadcast from './pages/admin/StaffBroadcast';
import AuditLogs from './pages/admin/AuditLogs';
import Backups from './pages/admin/Backups';
import PhoneNotifications from './pages/admin/PhoneNotifications';
import AdminLogin from './pages/admin/AdminLogin';
import AdminAccount from './pages/admin/AdminAccount';

export default function App() {
  useAuthInitialize();
  const { i18n } = useTranslation();
  useSiteSettings();
  const [showSplash, setShowSplash] = useState(true);
  const finishSplash = useCallback(() => setShowSplash(false), []);

  useEffect(() => {
    document.documentElement.setAttribute('dir', i18n.language === 'ar' ? 'rtl' : 'ltr');
    document.documentElement.setAttribute('lang', i18n.language);
  }, [i18n.language]);

  return (
    <ErrorBoundary>
      {showSplash && <SplashIntro onDone={finishSplash} />}
      {!showSplash && <WelcomeGuide />}
      <Routes>
        <Route element={<CustomerLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/book" element={<Booking />} />
          <Route path="/my-bookings" element={<MyBookings />} />
          <Route path="/barbers" element={<Barbers />} />
          <Route path="/barbers/:id" element={<BarberProfile />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="*" element={<NotFound />} />
        </Route>

        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<RequireAuth><AdminLayout /></RequireAuth>}>
          <Route index element={<AdminHome />} />
          <Route path="appointments" element={<RequirePermission permission={PERMISSIONS.APPOINTMENTS_VIEW_ALL}><AdminAppointments /></RequirePermission>} />
          <Route path="walk-ins" element={<RequirePermission permission={PERMISSIONS.WALKINS_CREATE}><WalkIns /></RequirePermission>} />
          <Route path="schedule" element={<RequirePermission permission={PERMISSIONS.SCHEDULE_MANAGE}><Schedule /></RequirePermission>} />
          <Route path="customers" element={<RequirePermission permission={PERMISSIONS.CUSTOMERS_VIEW}><Customers /></RequirePermission>} />
          <Route path="barbers" element={<RequirePermission permission={PERMISSIONS.STAFF_MANAGE}><AdminBarbers /></RequirePermission>} />
          <Route path="catalog" element={<RequirePermission permission={PERMISSIONS.CATEGORIES_MANAGE}><Catalog /></RequirePermission>} />
          <Route path="products" element={<RequirePermission permission={PERMISSIONS.PRODUCTS_MANAGE}><Products /></RequirePermission>} />
          <Route path="suppliers" element={<RequirePermission permission={PERMISSIONS.SUPPLIERS_MANAGE}><Suppliers /></RequirePermission>} />
          <Route path="purchase-orders" element={<RequirePermission permission={PERMISSIONS.PURCHASE_ORDERS_MANAGE}><PurchaseOrders /></RequirePermission>} />
          <Route path="taxes" element={<RequirePermission permission={PERMISSIONS.TAXES_MANAGE}><Taxes /></RequirePermission>} />
          <Route path="locations" element={<RequirePermission permission={PERMISSIONS.LOCATIONS_MANAGE}><Locations /></RequirePermission>} />
          <Route path="reports" element={<RequirePermission permission={PERMISSIONS.REPORTS_VIEW}><Reports /></RequirePermission>} />
          <Route path="settings" element={<RequirePermission permission={PERMISSIONS.SETTINGS_MANAGE}><Settings /></RequirePermission>} />
          <Route path="whatsapp" element={<RequirePermission permission={PERMISSIONS.WHATSAPP_INBOX}><WhatsAppInbox /></RequirePermission>} />
          <Route path="staff-broadcast" element={<RequirePermission permission={PERMISSIONS.STAFF_BROADCAST}><StaffBroadcast /></RequirePermission>} />
          <Route path="whatsapp-templates" element={<RequirePermission permission={PERMISSIONS.WHATSAPP_TEMPLATES_MANAGE}><WhatsAppTemplates /></RequirePermission>} />
          <Route path="audit-logs" element={<RequirePermission permission={PERMISSIONS.AUDIT_LOGS_VIEW}><AuditLogs /></RequirePermission>} />
          <Route path="backups" element={<RequirePermission permission={PERMISSIONS.BACKUPS_MANAGE}><Backups /></RequirePermission>} />
          <Route path="phone-notifications" element={<PhoneNotifications />} />
          <Route path="account" element={<AdminAccount />} />
        </Route>
      </Routes>
      <ToastContainer />
    </ErrorBoundary>
  );
}
