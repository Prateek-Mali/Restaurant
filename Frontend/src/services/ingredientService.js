import api from './api';

const ingredientService = {
  getAll: () => api.get('/ingredients').then((r) => r.data.ingredients),
  create: (payload) => api.post('/ingredients', payload).then((r) => r.data.ingredient),
  update: (id, payload) => api.put(`/ingredients/${id}`, payload).then((r) => r.data.ingredient),
  addStock: (id, qty, cost) => api.patch(`/ingredients/${id}/add`, { qty, cost }).then((r) => r.data.ingredient),
  remove: (id) => api.delete(`/ingredients/${id}`),
  waste: (id, qty, note) => api.patch(`/ingredients/${id}/waste`, { qty, note }).then((r) => r.data.ingredient),
  history: (startDate, endDate) => api.get('/ingredients/history', { params: { startDate, endDate } }).then((r) => r.data.history),
};

export default ingredientService;

// 0.44999999 → 0.45
export const qtyText = (n) => String(Number(Number(n || 0).toFixed(3)));
export const isLow = (i) => i.alertAt > 0 && i.stock <= i.alertAt;

// WhatsApp link to a supplier listing the low items. Free: a normal wa.me link, no API.
export function whatsappLink(phone, supplierName, items, restaurantName) {
  const digits = String(phone || '').replace(/\D/g, '');
  const number = digits.length === 10 ? `91${digits}` : digits;
  const list = items.map((i) => `- ${i.name} (left: ${qtyText(i.stock)} ${i.unit})`).join('\n');
  const text = `Hello ${supplierName || ''}, please send:\n${list}\n\n${restaurantName || ''}`.trim();
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
