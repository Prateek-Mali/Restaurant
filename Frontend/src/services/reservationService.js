import api from './api';

const getRange = (from, to) => api.get('/reservations', { params: { from, to } }).then((r) => r.data.reservations);
const getForDay = (date) => getRange(date, date);
const getRequests = () => api.get('/reservations', { params: { requests: 1 } }).then((r) => r.data.reservations);
const create = (body) => api.post('/reservations', body).then((r) => r.data.reservation);
const update = (id, body) => api.patch(`/reservations/${id}`, body).then((r) => r.data.reservation);
const getOnline = () => api.get('/reservations/online').then((r) => r.data.on);
const setOnline = (on) => api.patch('/reservations/online', { on }).then((r) => r.data.on);
// Public "Book a table" page (no login)
const publicInfo = (restaurantId) => api.get(`/reservations/public/${restaurantId}`).then((r) => r.data);
const publicTables = (restaurantId, at) => api.get(`/reservations/public/${restaurantId}/tables`, { params: { at } }).then((r) => r.data);
const publicRequest = (restaurantId, body) => api.post(`/reservations/public/${restaurantId}`, body).then((r) => r.data.code);
const publicMessage = (restaurantId, body) => api.post(`/reservations/public/${restaurantId}/message`, body);
// The customer's private link
const publicBooking = (code) => api.get(`/reservations/public/booking/${code}`).then((r) => r.data);
const publicBookingCancel = (code) => api.post(`/reservations/public/booking/${code}/cancel`);

export default { getRange, getForDay, getRequests, create, update, getOnline, setOnline, publicInfo, publicTables, publicRequest, publicMessage, publicBooking, publicBookingCancel };
