import api from './api';

const idOf = (bill) => bill.billNo || bill._id; // some old bills have no number

// filters: no, or from, to, table, mode, staff, show. before: the last bill already shown.
const list = (filters, before) => api.get('/bills', { params: { ...filters, before: before && idOf(before) } }).then((r) => r.data);
const filters = () => api.get('/bills/filters').then((r) => r.data);
const days = (from, to) => api.get('/bills/days', { params: { from, to } }).then((r) => r.data);
const record = (from, to) => api.get('/bills/record', { params: { from, to } }).then((r) => r.data);
// rows: 'bills' or 'dishes'
const csv = (from, to, rows) => api.get('/bills/csv', { params: { from, to, rows }, responseType: 'blob' }).then((r) => r.data);
const cancel = (bill, body) => api.patch(`/bills/${idOf(bill)}/cancel`, body).then((r) => r.data.bill);

export default { list, filters, days, record, csv, cancel };
