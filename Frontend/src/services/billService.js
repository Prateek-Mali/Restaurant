import api from './api';

const list = (before) => api.get('/bills', { params: { before } }).then((r) => r.data);
const cancel = (billNo, body) => api.patch(`/bills/${billNo}/cancel`, body).then((r) => r.data.bill);

export default { list, cancel };
