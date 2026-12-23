import api from './api';

// The menu's structure is defined once on the server (config/menuTaxonomy.js) and
// fetched here, so the form's dropdowns and the customer's tabs can't drift from
// what the API actually accepts.
const getTaxonomy = (tableId) => api.get('/menu/taxonomy', { params: { tableId } }).then((r) => r.data.taxonomy);
const saveCategory = (payload) => api.put('/menu/categories', payload).then((r) => r.data.taxonomy);
const deleteCategory = (section, key) => api.delete(`/menu/categories/${section}/${key}`).then((r) => r.data.taxonomy);
const getMenu = (tableId) => api.get('/menu', { params: { tableId } }).then((r) => r.data.items);
// The public website: { sections, dishes }
const getPublicMenu = (restaurantId) => api.get(`/menu/public/${restaurantId}`).then(({ data: { sections, dishes } }) => ({ sections, dishes }));
const getAllMenuItems = () => api.get('/menu/all').then((r) => r.data.items);
const createMenuItem = (payload) => api.post('/menu', payload).then((r) => r.data.item);
const updateMenuItem = (id, payload) => api.put(`/menu/${id}`, payload).then((r) => r.data.item);
const deleteMenuItem = (id) => api.delete(`/menu/${id}`);
const toggleAvailability = (id) => api.patch(`/menu/${id}/toggle-availability`).then((r) => r.data.item);

export default {
  getTaxonomy,
  saveCategory,
  deleteCategory,
  getMenu,
  getPublicMenu,
  getAllMenuItems,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  toggleAvailability,
};
