import api from './api';

async function getAllTables() {
  const { data } = await api.get('/tables');
  return data.tables;
}

async function callWaiter(tableId, reason) {
  const { data } = await api.post(`/tables/call/${tableId}`, { reason });
  return data;
}

async function resolveTable(tableId) {
  const { data } = await api.get(`/tables/resolve/${tableId}`);
  return data.table;
}

async function createTable(tableNumber, seats) {
  const { data } = await api.post('/tables', { tableNumber, seats });
  return data.table;
}

async function regenerateQR(id) {
  const { data } = await api.patch(`/tables/${id}/regenerate-qr`);
  return data.table;
}

async function setArea(id, area) {
  const { data } = await api.patch(`/tables/${id}/area`, { area });
  return data.table;
}

async function setSeats(id, seats) {
  const { data } = await api.patch(`/tables/${id}/seats`, { seats });
  return data.table;
}

async function deleteTable(id) {
  await api.delete(`/tables/${id}`);
}

async function getQrOrdering() {
  const { data } = await api.get('/tables/qr-ordering');
  return data.qrOrdering;
}

async function setQrOrdering(on) {
  const { data } = await api.patch('/tables/qr-ordering', { on });
  return data.qrOrdering;
}

async function getLocation() {
  const { data } = await api.get('/tables/location');
  return data;
}
async function setLocation(body) {
  const { data } = await api.patch('/tables/location', body);
  return data;
}

async function setTheme(theme) {
  const { data } = await api.patch('/tables/theme', { theme });
  return data.theme;
}

// Early warning on the menu: is this phone close enough to order?
async function checkNear(tableId, location) {
  const { data } = await api.post(`/tables/resolve/${tableId}/near`, location);
  return data;
}

export default { checkNear, setTheme, getLocation, setLocation, callWaiter, getQrOrdering, setQrOrdering, getAllTables, resolveTable, createTable, regenerateQR, setArea, setSeats, deleteTable };
