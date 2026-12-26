import api from './api';

const getActivity = () => api.get('/reports/activity').then((r) => r.data.logs);

// Emails today's summary to the logged-in admin now.
const sendDailySummary = () => api.post('/reports/daily-summary').then((r) => r.data);

// Last week's profit or loss with an Excel file: the switch of the Sunday email, and one to me now.
const getWeekly = () => api.get('/reports/weekly').then((r) => r.data);
const setWeekly = (on) => api.put('/reports/weekly', { on }).then((r) => r.data.on);
const setDaily = (daily) => api.put('/reports/weekly', { daily }).then((r) => r.data.on);
const setMonthly = (monthly) => api.put('/reports/weekly', { monthly }).then((r) => r.data.on);
const setReportParts = (parts) => api.put('/reports/weekly', { parts }).then((r) => r.data.parts);
const sendCa = (month) => api.post('/reports/ca', { month }, { timeout: 60000 }).then((r) => r.data);
// dates: { from, to }, empty = last week.
const sendWeekly = (dates = {}) => api.post('/reports/weekly', dates, { timeout: 60000 }).then((r) => r.data);

// Every outlet of this owner, same numbers as the super admin's Earnings page.
const getOutlets = (from, to) => api.get('/reports/outlets', { params: { from, to } }).then((r) => r.data);

// Day-end cash checks (YYYY-MM-DD).
const getCash = (from, to) => api.get('/reports/cash', { params: { from, to } }).then((r) => r.data.checks);
const saveCash = (day, payload) => api.put(`/reports/cash/${day}`, payload).then((r) => r.data.check);

// Closing a day: its report, and opening it again with a reason.
const getDay = (day) => api.get(`/reports/close/${day}`).then((r) => r.data);
const closeDay = (day, cash) => api.post(`/reports/close/${day}`, cash);
const openDay = (day, reason) => api.post(`/reports/close/${day}/open`, { reason });
const setDayEnd = (hour) => api.put('/reports/day-end', { hour });

// Rent, salary, gas and other running costs.
const getExpenses = (from, to) => api.get('/reports/expenses', { params: { from, to } }).then((r) => r.data);
const addExpense = (body) => api.post('/reports/expenses', body);
const changeExpense = (id, body) => api.put(`/reports/expenses/${id}`, body);
const deleteExpense = (id) => api.delete(`/reports/expenses/${id}`);

// ₹ a month: { rent, electricity, other }, null = not told, 0 = none. And the sales needed today to avoid a loss.
const setFixedCosts = (costs) => api.put('/reports/fixed-costs', costs).then((r) => r.data.monthly);
const getSalesNeeded = () => api.get('/reports/sales-needed').then((r) => r.data);

export default { setFixedCosts, getSalesNeeded, getDay, closeDay, openDay, setDayEnd, getExpenses, addExpense, changeExpense, deleteExpense, getCash, saveCash, getOutlets, getActivity, sendDailySummary, getWeekly, setWeekly, setDaily, setMonthly, setReportParts, sendWeekly, sendCa };
