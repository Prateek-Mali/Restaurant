import { waUrl } from '../utils/whatsapp';
import api from './api';

const ingredientService = {
  getAll: () => api.get('/ingredients').then((r) => r.data.ingredients),
  create: (payload) => api.post('/ingredients', payload).then((r) => r.data.ingredient),
  update: (id, payload) => api.put(`/ingredients/${id}`, payload).then((r) => r.data.ingredient),
  addStock: (id, qty, cost, useBy) => api.patch(`/ingredients/${id}/add`, { qty, cost, useBy }).then((r) => r.data.ingredient),
  startDates: () => api.post('/ingredients/start-dates').then((r) => r.data.count),
  remove: (id) => api.delete(`/ingredients/${id}`),
  waste: (id, qty, note) => api.patch(`/ingredients/${id}/waste`, { qty, note }).then((r) => r.data.ingredient),
  orders: () => api.get('/ingredients/purchase-orders').then((r) => r.data.orders),
  createOrder: (payload) => api.post('/ingredients/purchase-orders', payload).then((r) => r.data.order),
  receiveOrder: (id, items) => api.patch(`/ingredients/purchase-orders/${id}/receive`, { items }).then((r) => r.data.order),
  cancelOrder: (id) => api.patch(`/ingredients/purchase-orders/${id}/cancel`).then((r) => r.data.order),
  history: (startDate, endDate) => api.get('/ingredients/history', { params: { startDate, endDate } }).then((r) => r.data.history),
};

export default ingredientService;

// 0.44999999 → 0.45
export const qtyText = (n) => String(Number(Number(n || 0).toFixed(3)));
// Use within a week, or already too late: { late, text }, else null.
export function expiry(i, today = new Date()) {
  if (!i.useBy || !(i.stock > 0)) return null;
  const day = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
  if (i.useBy > day(7)) return null;
  const date = new Date(`${i.useBy}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return { late: i.useBy < day(0), text: i.useBy < day(0) ? `expired ${date}, do not use` : i.useBy === day(0) ? 'use today' : `use before ${date}` };
}
// Days it keeps: set by the admin, else the usual for this product. 0 = does not expire, null = not known.
export const shelfOf = (i) => i.shelfDays ?? i.usualDays ?? null;
// To buy: at or below its alert level, or counted below zero.
export const isLow = (i) => i.stock < 0 || (i.alertAt > 0 && i.stock <= i.alertAt);
// The part of it to buy. Below zero is a wrong count: count it again first.
export const toBuy = (i) => isLow(i) && i.stock >= 0;
// Nothing there and no alert level: a product this restaurant does not keep.
export const notStocked = (i) => i.stock === 0 && !(i.alertAt > 0);
// Below zero first, then the ones furthest below their alert level.
export const byNeed = (a, b) => (a.stock < 0 ? -1 : a.stock / a.alertAt) - (b.stock < 0 ? -1 : b.stock / b.alertAt) || a.stock - b.stock;

// WhatsApp link to a supplier listing the low items.
export function whatsappLink(phone, supplierName, items, restaurantName) {
  // A purchase order has the amount to send (qty); a low-stock list only has what is left.
  const list = items.map((i) => (i.qty ? `- ${i.name}: ${qtyText(i.qty)} ${i.unit}` : `- ${i.name} (left: ${qtyText(i.stock)} ${i.unit})`)).join('\n');
  const text = `Hello ${supplierName || ''}, please send:\n${list}\n\n${restaurantName || ''}`.trim();
  return waUrl(phone, text);
}
