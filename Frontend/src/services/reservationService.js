import api from './api';

async function getForDay(date) {
  const { data } = await api.get('/reservations', { params: { date } });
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

export default { getForDay, create, update };
