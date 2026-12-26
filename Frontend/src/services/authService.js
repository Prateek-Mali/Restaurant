import api from './api';

const login = (email, password) => api.post('/auth/login', { email, password }).then((r) => r.data);
const openOutlet = (id) => api.post('/auth/outlet', { id }).then((r) => r.data);
// token: given here, because the browser forgets it before the request leaves.
const logout = (token) => api.post('/auth/logout', {}, { headers: { Authorization: `Bearer ${token}` } });
const getMe = () => api.get('/auth/me').then((r) => r.data.user);
const updateMe = (payload) =>
  api.patch('/auth/me', payload).then((r) => {
    if (r.data.token) localStorage.setItem('token', r.data.token); // a new password ends the old login
    return { ...r.data.user, link: r.data.link };
  });
const getAllStaff = () => api.get('/auth/staff').then((r) => r.data.staff);
const registerStaff = (payload) => api.post('/auth/register', payload).then((r) => r.data);
const verifyEmail = (token) => api.post('/auth/verify', { token }).then((r) => r.data.message);
const askVerify = () => api.post('/auth/verify-email').then((r) => r.data);
const toggleStaffActive = (id) => api.patch(`/auth/staff/${id}/toggle-active`).then((r) => r.data.user);
const setStaffPin = (id, pin, password) => api.patch(`/auth/staff/${id}/pin`, { pin, password }).then((r) => r.data.hasPin);
const setStaffSalary = (id, salary) => api.patch(`/auth/staff/${id}/salary`, { salary }).then((r) => r.data.salary);
const deleteStaff = (id) => api.delete(`/auth/staff/${id}`);
const forgotPassword = (email) => api.post('/auth/forgot', { email }).then((r) => r.data.message);
const resetPassword = (token, password) => api.post('/auth/reset', { token, password }).then((r) => r.data.message);

export default { verifyEmail, askVerify, openOutlet, forgotPassword, resetPassword, login, logout, getMe, updateMe, getAllStaff, registerStaff, toggleStaffActive, setStaffPin, setStaffSalary, deleteStaff };
