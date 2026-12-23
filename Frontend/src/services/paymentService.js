import api from './api';

async function getRevenueSummary() {
  const { data } = await api.get('/payments/revenue');
  return data;
}

export default { getRevenueSummary };
