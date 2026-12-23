import api from './api';

// filters: no, or from, to, table, mode, staff, show. before: the last bill number already shown.
const list = (filters, before) => api.get('/bills', { params: { ...filters, before } }).then((r) => r.data);
const filters = () => api.get('/bills/filters').then((r) => r.data);
const days = (from, to) => api.get('/bills/days', { params: { from, to } }).then((r) => r.data);
// rows: 'bills' or 'dishes'
const csv = (from, to, rows) => api.get('/bills/csv', { params: { from, to, rows }, responseType: 'blob' }).then((r) => r.data);
const cancel = (billNo, body) => api.patch(`/bills/${billNo}/cancel`, body).then((r) => r.data.bill);

export default { list, filters, days, csv, cancel };
