import api from './api';

// Super admin (platform owner) API. Every call needs a superadmin login.

const getHealth = () => api.get('/super/health').then((r) => r.data.health);

const listRestaurants = () => api.get('/super/restaurants').then((r) => r.data.restaurants);
const createRestaurant = (payload) => api.post('/super/restaurants', payload).then((r) => r.data.restaurant);
const getRestaurant = (id) => api.get(`/super/restaurants/${id}`).then((r) => r.data);
const updateRestaurant = (id, payload) => api.patch(`/super/restaurants/${id}`, payload).then((r) => r.data.restaurant);
const deleteRestaurant = (id, confirmName) => api.delete(`/super/restaurants/${id}`, { data: { confirmName } });

const addStaff = (id, payload) => api.post(`/super/restaurants/${id}/staff`, payload).then((r) => r.data.user);
const updateStaff = (id, userId, payload) =>
  api.patch(`/super/restaurants/${id}/staff/${userId}`, payload).then((r) => r.data.user);
const deleteStaff = (id, userId) => api.delete(`/super/restaurants/${id}/staff/${userId}`);

const listErrors = () => api.get('/super/errors').then((r) => r.data.errors);

export default {
  getHealth,
  listRestaurants,
  createRestaurant,
  getRestaurant,
  updateRestaurant,
  deleteRestaurant,
  addStaff,
  updateStaff,
  deleteStaff,
  listErrors,
};
