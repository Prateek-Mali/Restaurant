import api from './api';

const list = () => api.get('/udhaar').then((r) => r.data.customers);
const one = (id) => api.get(`/udhaar/${id}`).then((r) => r.data);
const add = (body) => api.post('/udhaar', body).then((r) => r.data.customer);
const change = (id, body) => api.put(`/udhaar/${id}`, body);
const remove = (id) => api.delete(`/udhaar/${id}`);
const pay = (id, body) => api.post(`/udhaar/${id}/payments`, body);
const deletePayment = (id) => api.delete(`/udhaar/payments/${id}`);

export default { list, one, add, change, remove, pay, deletePayment };
