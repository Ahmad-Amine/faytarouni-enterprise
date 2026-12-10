import api from './apiClient';

export const catalogService = {
  categories: () => api.get('/categories').then((r) => r.data.data),
  services: (categoryId) => api.get('/services', { params: { category: categoryId } }).then((r) => r.data.data),
  barbers: () => api.get('/barbers').then((r) => r.data.data),
  barber: (id) => api.get(`/barbers/${id}`).then((r) => r.data.data),
  products: () => api.get('/products').then((r) => r.data.data),
  settings: () => api.get('/settings').then((r) => r.data.data),
};

export const bookingService = {
  monthAvailability: (month) => api.get('/availability', { params: { month } }).then((r) => r.data.data),
  daySlots: (date, duration, serviceIds = [], barberId) =>
    api
      .get(`/availability/${date}`, { params: { duration, serviceIds: serviceIds.join(','), barberId: barberId || undefined } })
      .then((r) => r.data.data),
  availableBarbers: (date, time, duration, serviceIds = []) =>
    api
      .get(`/availability/${date}/${time}/barbers`, { params: { duration, serviceIds: serviceIds.join(',') } })
      .then((r) => r.data.data),
  createAppointment: (payload) => api.post('/appointments', payload).then((r) => r.data.data),
  // "My bookings": no account, the phone number finds the customer's bookings.
  findByPhone: (phone) => api.post('/appointments/lookup', { phone }).then((r) => r.data.data),
  cancelByPhone: (id, phone) => api.post(`/appointments/${id}/cancel`, { phone }).then((r) => r.data.data),
};
