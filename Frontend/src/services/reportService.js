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

// Every outlet of this owner, same numbers as the super admin's Earnings page.
async function getOutlets(from, to) {
  const { data } = await api.get('/reports/outlets', { params: { from, to } });
  return data;
}

export default { getOutlets, getActivity, sendDailySummary };
