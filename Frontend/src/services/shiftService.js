import api from './api';

const mine = () => api.get('/shifts/me').then((r) => r.data.shift);
const start = (location) => api.post('/shifts/start', { location }).then((r) => r.data.shift);
const stop = (location) => api.post('/shifts/stop', { location }).then((r) => r.data.shift);
const list = (month) => api.get('/shifts', { params: { month } }).then((r) => r.data);
const add = (body) => api.post('/shifts', body);
const update = (id, body) => api.patch(`/shifts/${id}`, body);
const remove = (id) => api.delete(`/shifts/${id}`);

export default { mine, start, stop, list, add, update, remove };
