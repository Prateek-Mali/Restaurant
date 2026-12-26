import api from './api';
import { phoneId } from '../utils/phoneId';

const getKitchenOrders = () => api.get('/orders/kitchen').then((r) => r.data.orders);
const updateOrderStatus = (orderId, status, reason) => api.patch(`/orders/${orderId}/status`, { status, reason }).then((r) => r.data.order);
const placeOrder = (payload, config) => api.post('/orders', payload, { ...config, headers: { 'X-Phone': phoneId() } }).then((r) => r.data.order);
// { orders, me }: me says if this phone is on the bill (code), needs the code (needCode) or just paid (waitUntil).
const getTableOrders = (tableId) => api.get(`/orders/table/${tableId}`, { headers: { 'X-Phone': phoneId() } }).then((r) => r.data);
const getAllOrders = (params) => api.get('/orders', { params }).then((r) => r.data.orders);
const getOpenTabs = () => api.get('/orders/open-tabs').then((r) => r.data.tabs);
// { tabs, pending }: pending = paid tables whose food is not served yet, [{ table, since }].
const getFloor = () => api.get('/orders/open-tabs').then((r) => r.data);

// orderIds: the orders shown on screen, so only those get marked paid.
const checkoutTable = (tableId, body, config) => api.patch(`/orders/checkout/${tableId}`, body, config).then((r) => r.data);
const moveTable = (from, to) => api.patch('/orders/move-table', { from, to }).then((r) => r.data);
const uploadOfflineBills = (bills, config) => api.post('/orders/offline-bills', { bills }, config).then((r) => r.data);

// On the counter's printer. The server waits for the counter computer to answer.
const printAtCounter = (billNo) => api.post('/orders/print-bill', { billNo }, { timeout: 30000 });

export default {
  printAtCounter,
  uploadOfflineBills,
  moveTable,
  getKitchenOrders,
  updateOrderStatus,
  placeOrder,
  getTableOrders,
  getAllOrders,
  getOpenTabs,
  getFloor,
  checkoutTable,
};
