import api from './api';
import { restaurantOf } from '../utils/outside';

// The menu's structure is defined once on the server (config/menuTaxonomy.js) and
// fetched here, so the form's dropdowns and the customer's tabs can't drift from
// what the API actually accepts.
const getTaxonomy = (tableId) => (restaurantOf(tableId) ? outsideMenu(tableId).then((m) => m.taxonomy) : api.get('/menu/taxonomy', { params: { tableId } }).then((r) => r.data.taxonomy));
const saveCategory = (payload) => api.put('/menu/categories', payload).then((r) => r.data.taxonomy);
const deleteCategory = (section, key) => api.delete(`/menu/categories/${section}/${key}`).then((r) => r.data.taxonomy);
const getHappyHour = () => api.get('/menu/happy-hour').then((r) => r.data.happyHour);
const saveHappyHour = (body) => api.put('/menu/happy-hour', body);
const getMenu = (tableId) => (restaurantOf(tableId) ? outsideMenu(tableId).then((m) => m.dishes) : api.get('/menu', { params: { tableId } }).then((r) => r.data.items));
// The public website: { sections, dishes, taxonomy }
const getPublicMenu = (restaurantId) => api.get(`/menu/public/${restaurantId}`).then(({ data: { sections, dishes, taxonomy } }) => ({ sections, dishes, taxonomy }));
// Ordering from outside: the menu and its categories come in one answer, asked once when both are wanted together.
let asked = {};
function outsideMenu(id) {
  if (asked.id !== id || Date.now() - asked.at > 2000) {
    asked = { id, at: Date.now(), menu: getPublicMenu(restaurantOf(id)) };
    asked.menu.catch(() => { asked = {}; });
  }
  return asked.menu;
}
const getAllMenuItems = () => api.get('/menu/all').then((r) => r.data.items);
const createMenuItem = (payload) => api.post('/menu', payload).then((r) => r.data.item);
const updateMenuItem = (id, payload) => api.put(`/menu/${id}`, payload).then((r) => r.data.item);
const deleteMenuItem = (id) => api.delete(`/menu/${id}`);
const toggleAvailability = (id) => api.patch(`/menu/${id}/toggle-availability`).then((r) => r.data.item);

export default {
  getTaxonomy,
  saveCategory,
  deleteCategory,
  getHappyHour,
  saveHappyHour,
  getMenu,
  getPublicMenu,
  getAllMenuItems,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  toggleAvailability,
};
