import api from './api';

// The menu's structure is defined once on the server (config/menuTaxonomy.js) and
// fetched here, so the form's dropdowns and the customer's tabs can't drift from
// what the API actually accepts.
const getTaxonomy = () => api.get('/menu/taxonomy').then((r) => r.data.taxonomy);
const getMenu = (tableId) => api.get('/menu', { params: { tableId } }).then((r) => r.data.items);
const getAllMenuItems = () => api.get('/menu/all').then((r) => r.data.items);
const createMenuItem = (payload) => api.post('/menu', payload).then((r) => r.data.item);
const updateMenuItem = (id, payload) => api.put(`/menu/${id}`, payload).then((r) => r.data.item);
const deleteMenuItem = (id) => api.delete(`/menu/${id}`);
const toggleAvailability = (id) => api.patch(`/menu/${id}/toggle-availability`).then((r) => r.data.item);

export default {
  getTaxonomy,
  getMenu,
  getAllMenuItems,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  toggleAvailability,
};
