import api from './api';

async function getKitchenOrders() {
  const { data } = await api.get('/orders/kitchen');
  return data.orders;
}

async function updateOrderStatus(orderId, status) {
  const { data } = await api.patch(`/orders/${orderId}/status`, { status });
  return data.order;
}

async function placeOrder(payload, config) {
  const { data } = await api.post('/orders', payload, config);
  return data.order;
}

async function getOrdersByTable(tableId) {
  const { data } = await api.get(`/orders/table/${tableId}`);
  return data.orders;
}

async function getAllOrders(params) {
  const { data } = await api.get('/orders', { params });
  return data.orders;
}

async function getOpenTabs() {
  const { data } = await api.get('/orders/open-tabs');
  return data.tabs;
}

// orderIds: the orders shown on screen, so only those get marked paid.
async function checkoutTable(tableId, orderIds, discount, payMode) {
  const { data } = await api.patch(`/orders/checkout/${tableId}`, { orderIds, discount, payMode });
  return data;
}

async function moveTable(from, to) {
  const { data } = await api.patch('/orders/move-table', { from, to });
  return data;
}

async function uploadOfflineBills(bills) {
  const { data } = await api.post('/orders/offline-bills', { bills });
  return data;
}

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
