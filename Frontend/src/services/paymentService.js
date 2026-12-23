import api from './api';

const getRevenueSummary = () => api.get('/payments/revenue').then((r) => r.data);

export default { getRevenueSummary };
