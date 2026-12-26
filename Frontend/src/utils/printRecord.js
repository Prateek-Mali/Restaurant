import { formatCurrency } from './formatCurrency';
import { paidByText } from './payment';
import { printHtml } from './printBill';

const safe = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const rs = formatCurrency;
const no = (n) => (n ? String(n).padStart(4, '0') : 'No number');
const nos = (list) => `${list.slice(0, 30).map(no).join(', ')}${list.length > 30 ? ` and ${list.length - 30} more` : ''}`;
const time = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const date = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const table = (heads, rows, foot) => `<table><thead><tr>${heads.map((h) => `<th>${safe(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${safe(c)}</td>`).join('')}</tr>`).join('')}${foot ? `<tr class="total">${foot.map((c) => `<td>${safe(c)}</td>`).join('')}</tr>` : ''}</tbody></table>`;

const CSS = `
    @page { size: A4; margin: 14mm; }
    body { margin: 0; font: 12px/1.45 Arial, sans-serif; color: #000; }
    h1 { font-size: 20px; margin: 0 0 2px; } h2 { font-size: 14px; margin: 18px 0 6px; break-after: avoid; }
    table { width: 100%; border-collapse: collapse; } thead { display: table-header-group; } tr { break-inside: avoid; }
    th, td { border: 1px solid #999; padding: 4px 6px; text-align: right; overflow-wrap: anywhere; } th:first-child, td:first-child { text-align: left; }
    th { background: #eee; } .total td { font-weight: 700; } .sign { margin-top: 40px; display: flex; justify-content: space-between; }
  `;

// The sales and GST record on A4, for the accountant or a tax officer. d: GET /api/bills/record.
export function recordHtml(d) {
  const { restaurant: r, totals: t, seals } = d;
  const sum = (k) => d.rates.reduce((s, x) => s + x[k], 0);
  const checks = [
    d.missing.length ? `Bill numbers missing: ${nos(d.missing)}.` : t.first && 'No bill number is missing.',
    seals.broken.length ? `WARNING: these bills do not match their seal and may have been changed: ${nos(seals.broken)}.` : seals.sealed > 0 && `${seals.sealed} ${seals.sealed === 1 ? 'bill was' : 'bills were'} checked against the seal made when saved. None was changed.`,
    t.bills + t.cancelled > seals.sealed && `${t.bills + t.cancelled - seals.sealed} older ${t.bills + t.cancelled - seals.sealed === 1 ? 'bill was' : 'bills were'} made before seals were used.`,
  ].filter(Boolean);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Sales and GST record ${safe(d.from)} to ${safe(d.to)}</title><style>
${CSS}</style></head><body>
    <h1>${safe(r.name)}</h1>
    <div>Address: ${safe(r.address || 'not filled in')}</div><div>GSTIN: ${safe(r.gstin || 'not filled in')} &nbsp; FSSAI: ${safe(r.fssai || 'not filled in')}</div>
    <h2>Sales and GST record, ${safe(date(d.from))} to ${safe(date(d.to))}</h2>
    ${table(['Summary', 'Amount'], [
      ['Paid bills', t.bills], ['Bill numbers', t.first ? `${no(t.first)} to ${no(t.last)}` : 'None'], ['Discounts given', rs(t.discount)],
      ['Paid by cash', rs(t.cash)], ['Paid by UPI', rs(t.upi)], ['Paid by card', rs(t.card)], ...(t.other > 0 ? [['Payment not recorded', rs(t.other)]] : []),
      ['Cancelled bills (not in the sales)', `${t.cancelled} (${rs(t.cancelledAmount)})`],
    ], ['Total sales, GST included', rs(t.sales)])}
    <h2>GST (SAC 996331, restaurant service)</h2>
    ${table(['GST rate', 'Bills', 'Sales with GST', 'Taxable value', 'CGST', 'SGST'], d.rates.map((x) => [`${x._id}%`, x.bills, rs(x.value), rs(x.taxable), rs(x.cgst), rs(x.sgst)]), ['Total', sum('bills'), rs(sum('value')), rs(sum('taxable')), rs(sum('cgst')), rs(sum('sgst'))])}
    ${d.cancelled.length ? `<h2>Cancelled bills</h2>${table(['Bill', 'Amount', 'Cancelled', 'By', 'Reason'], d.cancelled.map((b) => [no(b.billNo), rs(b.payable), time(b.cancelled.at), b.cancelled.byName, b.cancelled.reason]))}` : ''}
    <h2>Checks</h2>${checks.map((c) => `<div>${safe(c)}</div>`).join('')}
    <h2>All bills</h2>
    ${d.bills ? table(['Bill', 'Paid at', 'Paid by', 'Taxable', 'CGST', 'SGST', 'Total'], d.bills.map((b) => [`${no(b.billNo)}${b.cancelled ? ' CANCELLED' : ''}`, time(b.paidAt), paidByText(b) || 'Not recorded', rs(b.taxable), rs(b.cgst), rs(b.sgst), rs(b.payable)])) : '<div>There are more than 1,000 bills in these dates, so they are in the downloaded file (Download bills).</div>'}
    <div class="sign"><span>Made on ${safe(time(new Date()))} by ${safe(d.by)}</span><span>Signature: ______________________</span></div>
  </body></html>`;
}

export const printRecord = (d) => printHtml(recordHtml(d));

// One report from the report list on A4.
export const printReport = ({ restaurant, title, about, dates, heads, rows, foot }) => printHtml(`<!doctype html><html><head><meta charset="utf-8"><title>${safe(title)} ${safe(dates)}</title><style>${CSS}</style></head><body>
    <h1>${safe(restaurant)}</h1><h2>${safe(title)}, ${safe(dates)}</h2><div style="margin-bottom:8px">${safe(about)}</div>
    ${table(heads, rows, foot)}
    <div class="sign"><span>Made on ${safe(time(new Date()))}</span></div>
  </body></html>`);
