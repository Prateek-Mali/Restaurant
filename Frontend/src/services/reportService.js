import api from './api';

const getActivity = () => api.get('/reports/activity').then((r) => r.data.logs);

// Emails today's summary to the logged-in admin now.
const sendDailySummary = () => api.post('/reports/daily-summary').then((r) => r.data);

// Every outlet of this owner, same numbers as the super admin's Earnings page.
const getOutlets = (from, to) => api.get('/reports/outlets', { params: { from, to } }).then((r) => r.data);

// Day-end cash checks (YYYY-MM-DD).
const getCash = (from, to) => api.get('/reports/cash', { params: { from, to } }).then((r) => r.data.checks);
const saveCash = (day, payload) => api.put(`/reports/cash/${day}`, payload).then((r) => r.data.check);

export default { getCash, saveCash, getOutlets, getActivity, sendDailySummary };
