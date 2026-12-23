import api from './api';

const getKitchenOrders = () => api.get('/orders/kitchen').then((r) => r.data.orders);
const updateOrderStatus = (orderId, status) => api.patch(`/orders/${orderId}/status`, { status }).then((r) => r.data.order);
const placeOrder = (payload, config) => api.post('/orders', payload, config).then((r) => r.data.order);
const getOrdersByTable = (tableId) => api.get(`/orders/table/${tableId}`).then((r) => r.data.orders);
const getAllOrders = (params) => api.get('/orders', { params }).then((r) => r.data.orders);
const getOpenTabs = () => api.get('/orders/open-tabs').then((r) => r.data.tabs);

// orderIds: the orders shown on screen, so only those get marked paid.
const checkoutTable = (tableId, body, config) => api.patch(`/orders/checkout/${tableId}`, body, config).then((r) => r.data);
const moveTable = (from, to) => api.patch('/orders/move-table', { from, to }).then((r) => r.data);
const uploadOfflineBills = (bills) => api.post('/orders/offline-bills', { bills }).then((r) => r.data);

export default {
  uploadOfflineBills,
  moveTable,
  getKitchenOrders,
  updateOrderStatus,
  placeOrder,
  getOrdersByTable,
  getAllOrders,
  getOpenTabs,
  checkoutTable,
};
