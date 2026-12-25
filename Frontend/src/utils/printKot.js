// Prints a kitchen ticket (KOT) for one order on the device's default printer
// (USB/Bluetooth thermal printer, 58 or 80 mm). Uses a hidden iframe so only the
// ticket prints, not the kitchen screen. For printing without the print dialog,
// open the kitchen screen in Chrome started with --kiosk-printing.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// station: print only that station's lines (e.g. 'Bar'); '' = Kitchen; undefined = all.
// A combo shows at every station that makes a dish in it.
export const stationsOf = (it) => (it.parts?.length ? it.parts : [it]).map((x) => x.station || 'Kitchen');
export function printKot(order, restaurantName = '', station) {
  const lines = station ? order.items.filter((it) => stationsOf(it).includes(station)) : order.items;
  if (!lines.length) return; // nothing for this station
  const time = new Date(order.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const items = lines.map((it) => `<tr><td class="q">${it.quantity} ×</td><td>${esc(it.name)}${it.note ? `<br><b>** ${esc(it.note)} **</b>` : ''}</td></tr>`).join('');

  const html = `<!doctype html><html><head><style>
    @page { size: 80mm auto; margin: 3mm; }
    body { font-family: monospace; font-size: 13px; margin: 0; color: #000; }
    h1 { font-size: 16px; text-align: center; margin: 0 0 4px; }
    .row { display: flex; justify-content: space-between; font-weight: bold; font-size: 15px; }
    hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 15px; }
    td { padding: 2px 0; vertical-align: top; } .q { width: 38px; font-weight: bold; }
  </style></head><body>
    <h1>KOT${station ? ` · ${esc(station)}` : ''}${restaurantName ? ` · ${esc(restaurantName)}` : ''}</h1>
    <div class="row"><span>${order.collectAt ? `COLLECT ${new Date(order.collectAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ${esc(order.name)}` : `Table ${esc(order.table?.tableNumber ?? '-')}${order.table?.area ? ` · ${esc(order.table.area)}` : ''}`}</span><span>${time}</span></div>
    ${order.token ? `<div style="font-size:22px;font-weight:bold;text-align:center">TOKEN ${esc(order.token)}</div>` : order.orderNo ? `<div style="font-size:22px;font-weight:bold;text-align:center">ORDER ${esc(order.orderNo)}</div>` : ''}
    <div>#${esc(order._id.slice(-6).toUpperCase())}</div>
    ${order.offlineAt ? `<div style="font-weight:bold">Taken ${new Date(order.offlineAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, no internet${order.kitchenTold ? '. ALREADY GIVEN BY HAND' : ''}</div>` : ''}
    <hr /><table>${items}</table><hr />${order.collectAt && order.note ? `<b>** ${esc(order.note)} **</b>` : ''}
  </body></html>`;

  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  frame.contentDocument.write(html);
  frame.contentDocument.close();
  frame.contentWindow.focus();
  frame.contentWindow.print();
  setTimeout(() => frame.remove(), 1000);
}
