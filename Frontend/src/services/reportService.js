import api from './api';

async function getActivity() {
  const { data } = await api.get('/reports/activity');
  return data.logs;
}

// Emails today's summary to the logged-in admin now.
async function sendDailySummary() {
  const { data } = await api.post('/reports/daily-summary');
  return data;
}

export default { getActivity, sendDailySummary };
