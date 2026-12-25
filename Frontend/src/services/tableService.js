import api from './api';
import reservationService from './reservationService';
import { restaurantOf } from '../utils/outside';

const getAllTables = () => api.get('/tables').then((r) => r.data.tables);
const callWaiter = (tableId, reason) => api.post(`/tables/call/${tableId}`, { reason }).then((r) => r.data);
// Ordering from outside: the restaurant's public details in place of a table.
const outside = (id) => reservationService.publicInfo(id).then((i) => ({ restaurantName: i.name, theme: i.theme, qrOrdering: i.collect, phone: i.phone }));
const resolveTable = (tableId) => (restaurantOf(tableId) ? outside(restaurantOf(tableId)) : api.get(`/tables/resolve/${tableId}`).then((r) => r.data.table));
// To pay a table's bill by UPI: { qr, link }. link only for a business UPI ID.
const getPayQr = (tableId, amount) => api.get(`/tables/resolve/${tableId}/pay-qr`, { params: { amount } }).then((r) => r.data);
const createTable = (tableNumber, seats) => api.post('/tables', { tableNumber, seats }).then((r) => r.data.table);
const regenerateQR = (id) => api.patch(`/tables/${id}/regenerate-qr`).then((r) => r.data.table);
const setArea = (id, area) => api.patch(`/tables/${id}/area`, { area }).then((r) => r.data.table);
const setSeats = (id, seats) => api.patch(`/tables/${id}/seats`, { seats }).then((r) => r.data.table);
const getFloorPlan = () => api.get('/tables/floor-plan').then((r) => ({ room: r.data.room, tables: r.data.tables }));
const saveFloorPlan = ({ room, tables }) => api.put('/tables/floor-plan', { room, tables: tables.map(({ _id, x, y, turn }) => ({ _id, x, y, turn })) });
const deleteTable = (id) => api.delete(`/tables/${id}`);
const sendOtp = (tableId, phone) => api.post(`/tables/resolve/${tableId}/otp`, { phone }).then((r) => r.data);
const checkOtp = (tableId, phone, code) => api.post(`/tables/resolve/${tableId}/otp/check`, { phone, code }).then((r) => r.data.phoneToken);
const getPhoneCheck = () => api.get('/tables/phone-check').then((r) => r.data);
const setPhoneCheck = (on) => api.patch('/tables/phone-check', { on }).then((r) => r.data);
const getQrOrdering = () => api.get('/tables/qr-ordering').then((r) => r.data.qrOrdering);
const setQrOrdering = (on) => api.patch('/tables/qr-ordering', { on }).then((r) => r.data.qrOrdering);
const getLocation = () => api.get('/tables/location').then((r) => r.data);
const setLocation = (body) => api.patch('/tables/location', body).then((r) => r.data);
const setTheme = (theme) => api.patch('/tables/theme', { theme }).then((r) => r.data.theme);

// Early warning on the menu: is this phone close enough to order?
const checkNear = (tableId, location) => api.post(`/tables/resolve/${tableId}/near`, location).then((r) => r.data);

export default {
  getPayQr,
  sendOtp,
  checkOtp,
  getPhoneCheck,
  setPhoneCheck, checkNear, setTheme, getLocation, setLocation, callWaiter, getQrOrdering, setQrOrdering, getAllTables, resolveTable, createTable, regenerateQR, setArea, setSeats, getFloorPlan, saveFloorPlan, deleteTable };
