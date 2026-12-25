import api from './api';

const list = () => api.get('/waiting').then((r) => r.data.waiting);
const add = (body) => api.post('/waiting', body);
const setStatus = (id, status) => api.patch(`/waiting/${id}`, { status });

export default { list, add, setStatus };
