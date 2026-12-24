import api from './api';

const list = () => api.get('/customers').then((r) => r.data);
const visits = (phone) => api.post('/customers/visits', { phone }).then((r) => r.data);
const setReward = (body) => api.put('/customers/reward', body).then((r) => r.data.reward);

export default { list, visits, setReward };
