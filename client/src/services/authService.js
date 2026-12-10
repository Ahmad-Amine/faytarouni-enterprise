import api from './apiClient';

// Only the shop admin signs in.
export const authService = {
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data.data),
  logout: () => api.post('/auth/logout'),
  getMe: () => api.get('/auth/me').then((r) => r.data.data),
  updateProfile: (payload) => api.patch('/auth/profile', payload).then((r) => r.data.data),
  updatePassword: (payload) => api.patch('/auth/password', payload),
};
