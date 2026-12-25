import api from './api';

// Order and collect. The customer (no login): code is the secret in their private link.
const place = (restaurantId, body) => api.post(`/collect/public/${restaurantId}`, body).then((r) => r.data.code);
const getMine = (code) => api.get(`/collect/public/order/${code}`).then((r) => r.data);
const paid = (code, utr) => api.post(`/collect/public/order/${code}/paid`, { utr }).then((r) => r.data);
// Staff
const list = () => api.get('/collect').then((r) => r.data.orders);
const update = (id, status, reason) => api.patch(`/collect/${id}`, { status, reason }, { timeout: 30000 }).then((r) => r.data.order);
const getOnline = () => api.get('/collect/online').then((r) => r.data.on);
const setOnline = (on) => api.patch('/collect/online', { on }).then((r) => r.data.on);

export default { place, getMine, paid, list, update, getOnline, setOnline };
