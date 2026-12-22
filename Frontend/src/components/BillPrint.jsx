import { formatCurrency } from '../utils/formatCurrency';

// The bill a cashier prints after settling: logo, bill number, items, discount, GST split.
// Menu prices include 5% GST; GST is worked out on what the customer pays after discount.
export function BillPrint({ bill }) {
  const r = bill.restaurant || {};
  const halfTax = Math.round(((bill.payable - bill.payable / 1.05) / 2) * 100) / 100;
  const row = { display: 'flex', justifyContent: 'space-between', padding: '3px 0' };
  return (
    <div style={{ fontFamily: "'Public Sans', system-ui, sans-serif", fontSize: 13, color: 'var(--text, #2B2420)', lineHeight: 1.45 }}>
      <div style={{ textAlign: 'center', borderBottom: '1px dashed var(--faint, #B3ABA1)', paddingBottom: 8, marginBottom: 8 }}>
        {r.logoUrl && <img src={r.logoUrl} alt="" style={{ maxHeight: 56, maxWidth: 160, objectFit: 'contain', marginBottom: 4 }} onError={(e) => (e.currentTarget.style.display = 'none')} />}
        <div style={{ fontWeight: 800, fontSize: 16 }}>{r.name}</div>
        {r.address && <div>{r.address}</div>}
        {r.gstin && <div>GSTIN: {r.gstin}</div>}
        {r.fssai && <div>FSSAI: {r.fssai}</div>}
        <div style={{ fontWeight: 700, marginTop: 4 }}>
          {r.gstin ? 'Tax Invoice' : 'Bill'} No. {bill.billNo}
        </div>
        <div>
          Table {bill.tableNumber}{bill.area ? ` · ${bill.area}` : ''} · {new Date(bill.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
        </div>
      </div>
      {bill.items.map((it, i) => (
        <div key={i} style={row}>
          <span>{it.quantity}× {it.name}</span>
          <span>{formatCurrency(it.price * it.quantity)}</span>
        </div>
      ))}
      <div style={{ borderTop: '1px dashed var(--faint, #B3ABA1)', marginTop: 8, paddingTop: 8 }}>
        {bill.discount > 0 && (
          <>
            <div style={row}><span>Subtotal</span><span>{formatCurrency(bill.totalAmount)}</span></div>
            <div style={row}><span>Discount</span><span>− {formatCurrency(bill.discount)}</span></div>
          </>
        )}
        <div style={{ ...row, color: 'var(--muted, #5C5148)', fontSize: 12 }}><span>Taxable value (SAC 996331)</span><span>{formatCurrency(bill.payable - 2 * halfTax)}</span></div>
        <div style={{ ...row, color: 'var(--muted, #5C5148)', fontSize: 12 }}><span>CGST 2.5%</span><span>{formatCurrency(halfTax)}</span></div>
        <div style={{ ...row, color: 'var(--muted, #5C5148)', fontSize: 12 }}><span>SGST 2.5%</span><span>{formatCurrency(halfTax)}</span></div>
        <div style={{ ...row, fontWeight: 800, fontSize: 15, marginTop: 4 }}><span>Total (incl. GST)</span><span>{formatCurrency(bill.payable)}</span></div>
        {bill.payMode && <div style={{ ...row, fontSize: 12, color: 'var(--muted, #5C5148)' }}><span>Paid by</span><span>{bill.payMode.toUpperCase()}</span></div>}
      </div>
      <div style={{ textAlign: 'center', marginTop: 10, fontSize: 12, color: 'var(--faint, #8C8073)' }}>Thank you, visit again!</div>
    </div>
  );
}
