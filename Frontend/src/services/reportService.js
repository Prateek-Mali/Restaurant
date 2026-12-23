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

// Day-end cash checks (YYYY-MM-DD).
const getCash = (from, to) => api.get('/reports/cash', { params: { from, to } }).then((r) => r.data.checks);
const saveCash = (day, payload) => api.put(`/reports/cash/${day}`, payload).then((r) => r.data.check);

export default { getCash, saveCash, getOutlets, getActivity, sendDailySummary };
