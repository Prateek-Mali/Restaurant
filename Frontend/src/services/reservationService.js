import api from './api';

async function getRange(from, to) {
  const { data } = await api.get('/reservations', { params: { from, to } });
  return data.reservations;
}
const getForDay = (date) => getRange(date, date);
async function getRequests() {
  const { data } = await api.get('/reservations', { params: { requests: 1 } });
  return data.reservations;
}
async function create(body) {
  const { data } = await api.post('/reservations', body);
  return data.reservation;
}
async function update(id, body) {
  const { data } = await api.patch(`/reservations/${id}`, body);
  return data.reservation;
}
async function getOnline() {
  const { data } = await api.get('/reservations/online');
  return data.on;
}
async function setOnline(on) {
  const { data } = await api.patch('/reservations/online', { on });
  return data.on;
}
// Public "Book a table" page (no login)
async function publicInfo(restaurantId) {
  const { data } = await api.get(`/reservations/public/${restaurantId}`);
  return data;
}
async function publicRequest(restaurantId, body) {
  await api.post(`/reservations/public/${restaurantId}`, body);
}

export default { getRange, getForDay, getRequests, create, update, getOnline, setOnline, publicInfo, publicRequest };
