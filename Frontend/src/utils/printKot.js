import { printHtml } from './printBill';

// Prints a kitchen ticket (KOT) for one order on this computer's default printer, the same way and width as a bill.
// The one number of an order, the same on the kitchen card, the bill and the kitchen slip. Without one (old, or not sent yet): its time.
export const orderName = (o) => (o.token ? `Token ${o.token}` : o.orderNo ? `Order ${o.orderNo}` : `Order of ${new Date(o.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// station: print only that station's lines (e.g. 'Bar'); '' = Kitchen; undefined = all.
// A combo shows at every station that makes a dish in it.
export const stationsOf = (it) => (it.parts?.length ? it.parts : [it]).map((x) => x.station || 'Kitchen');
// copy: says COPY on top, so the kitchen does not cook it twice.
export function printKot(order, restaurantName = '', station, copy) {
  const lines = station ? order.items.filter((it) => stationsOf(it).includes(station)) : order.items;
  if (!lines.length) return; // nothing for this station
  const time = new Date(order.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const items = lines.map((it) => `<tr><td class="q">${it.quantity} ×</td><td>${esc(it.name)}${it.note ? `<br><b>** ${esc(it.note)} **</b>` : ''}</td></tr>`).join('');

  const html = `<!doctype html><html><head><style>
    @page { margin: 0; }
    body { font-family: monospace; font-size: 13px; margin: 0 auto; max-width: 72mm; padding: 2mm 1mm 6mm; box-sizing: border-box; overflow-wrap: anywhere; color: #000; }
    h1 { font-size: 16px; text-align: center; margin: 0 0 4px; }
    .row { display: flex; justify-content: space-between; font-weight: bold; font-size: 15px; }
    hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 15px; }
    td { padding: 2px 0; vertical-align: top; } .q { width: 38px; font-weight: bold; }
  </style></head><body>
    ${copy ? '<h1>COPY, ALREADY PRINTED</h1>' : ''}
    <h1>Kitchen slip${station ? ` · ${esc(station)}` : ''}${restaurantName ? ` · ${esc(restaurantName)}` : ''}</h1>
    <div class="row"><span>${order.collectAt ? `COLLECT ${new Date(order.collectAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ${esc(order.name)}` : `Table ${esc(order.table?.tableNumber ?? '-')}${order.table?.area ? ` · ${esc(order.table.area)}` : ''}`}</span><span>${time}</span></div>
    ${order.token ? `<div style="font-size:22px;font-weight:bold;text-align:center">TOKEN ${esc(order.token)}</div>` : order.orderNo ? `<div style="font-size:22px;font-weight:bold;text-align:center">ORDER ${esc(order.orderNo)}</div>` : ''}
    ${order.collectAt && order.billNo ? `<div>Bill ${esc(order.billNo)}</div>` : ''}
    ${order.offlineAt ? `<div style="font-weight:bold">Taken ${new Date(order.offlineAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, no internet${order.kitchenTold ? '. ALREADY GIVEN BY HAND' : ''}</div>` : ''}
    <hr /><table>${items}</table><hr />${order.collectAt && order.note ? `<b>** ${esc(order.note)} **</b>` : ''}
  </body></html>`;

  autoKot.first(order._id); // printed by hand: it does not come out by itself as well
  printHtml(html);
}

// The KOT button in Payments: what the kitchen has no paper for yet. All printed or cooking already: the same tickets again, as a copy.
export function printKots(orders, restaurantName) {
  const fresh = orders.filter((o) => o.status === 'placed' && !autoKot.printed(o._id));
  (fresh.length ? fresh : orders).forEach((o) => printKot(o, restaurantName, undefined, !fresh.length));
}

const printedIds = () => JSON.parse(localStorage.getItem('kotPrinted') || '[]');
// Kept on this computer only: the one next to the printer prints the tickets, see hooks/useKitchenTickets.js.
export const autoKot = {
  // The switch holds the restaurant it was turned on for: an owner looking at another outlet here must not print its tickets.
  on: (restaurantId) => {
    if (restaurantId && localStorage.getItem('autoKot') === '1') autoKot.set(restaurantId); // turned on before the restaurant was kept
    return localStorage.getItem('autoKot') === restaurantId;
  },
  set: (restaurantId) => {
    localStorage.setItem('autoKot', restaurantId || '0');
    localStorage.setItem('kotSince', Date.now()); // orders from before this are not printed
  },
  since: () => Number(localStorage.getItem('kotSince')),
  printed: (id) => printedIds().includes(id),
  // true the first time for this order. Print again: the button on its card.
  first: (id) => {
    if (autoKot.printed(id)) return false;
    localStorage.setItem('kotPrinted', JSON.stringify([...printedIds(), id].slice(-300)));
    return true;
  },
};
