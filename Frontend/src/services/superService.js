import api from './api';

// Super admin (platform owner) API. Every call needs a superadmin login.

const getHealth = () => api.get('/super/health').then((r) => r.data.health);
const listRestaurants = () => api.get('/super/restaurants').then((r) => r.data.restaurants);
const createRestaurant = (payload) => api.post('/super/restaurants', payload).then((r) => r.data.restaurant);
const getRestaurant = (id) => api.get(`/super/restaurants/${id}`).then((r) => r.data);
const updateRestaurant = (id, payload) => api.patch(`/super/restaurants/${id}`, payload).then((r) => r.data.restaurant);
const deleteRestaurant = (id, confirmName) => api.delete(`/super/restaurants/${id}`, { data: { confirmName } });
const downloadBills = (id) => api.get(`/super/restaurants/${id}/bills`, { responseType: 'blob' }).then((r) => r.data);
const addStaff = (id, payload) => api.post(`/super/restaurants/${id}/staff`, payload).then((r) => r.data.user);
const updateStaff = (id, userId, payload) =>
  api.patch(`/super/restaurants/${id}/staff/${userId}`, payload).then((r) => r.data.user);
const deleteStaff = (id, userId) => api.delete(`/super/restaurants/${id}/staff/${userId}`);
const renewRestaurant = (id, planId) => api.post(`/super/restaurants/${id}/renew`, { planId }).then((r) => r.data.restaurant);
const getSettings = () => api.get('/super/settings').then((r) => r.data.settings);
const saveSettings = (payload) => api.put('/super/settings', payload).then((r) => r.data.settings);
const getEarnings = (from, to) => api.get('/super/earnings', { params: { from, to } }).then((r) => r.data);
const listErrors = () => api.get('/super/errors').then((r) => r.data.errors);

export default {
  renewRestaurant,
  getSettings,
  saveSettings,
  getEarnings,
  getHealth,
  listRestaurants,
  createRestaurant,
  getRestaurant,
  updateRestaurant,
  deleteRestaurant,
  downloadBills,
  addStaff,
  updateStaff,
  deleteStaff,
  listErrors,
};
