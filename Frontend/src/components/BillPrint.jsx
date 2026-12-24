import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { autoPrint, printBill } from '../utils/printBill';
import { formatCurrency } from '../utils/formatCurrency';
import { paidByText } from '../utils/payment';
import { cameAt, halfTaxOf } from '../utils/whatsapp';

// The bill a cashier prints after settling: logo, bill number, items, discount, GST split.
// mark: a word on top of a copy, like Duplicate. auto: a bill just paid, it prints by itself if this computer is set to (Printer page).
// The same bill as a WhatsApp message: billText in utils/whatsapp.js.
export function BillPrint({ bill, mark, auto }) {
  useEffect(() => {
    if (!auto || !autoPrint.on()) return;
    const t = setTimeout(printBill, 50); // cleared when React runs this twice in dev, so one paper comes out
    return () => clearTimeout(t);
  }, [auto]);
  const r = bill.restaurant || {};
  const halfTax = halfTaxOf(bill.payable);
  const row = { display: 'flex', justifyContent: 'space-between', gap: 8, padding: '3px 0' };
  return (
    <div className="bill-print" style={{ fontFamily: "'Public Sans', system-ui, sans-serif", fontSize: 13, color: 'var(--text, #2B2420)', lineHeight: 1.45 }}>
      <style>{'@media print { body * { visibility: hidden; } .bill-print, .bill-print * { visibility: visible; } .bill-print { position: absolute; left: 0; top: 0; width: 80mm; } }'}</style>
      {mark && <div style={{ textAlign: 'center', fontWeight: 800, fontSize: 15, border: '1.5px solid currentColor', padding: '2px 0', marginBottom: 8 }}>{mark}</div>}
      <div style={{ textAlign: 'center', borderBottom: '1px dashed var(--faint, #B3ABA1)', paddingBottom: 8, marginBottom: 8 }}>
        {r.logoUrl && <img src={r.logoUrl} alt="" style={{ maxHeight: 56, maxWidth: 160, objectFit: 'contain', marginBottom: 4 }} onError={(e) => (e.currentTarget.style.display = 'none')} />}
        <div style={{ fontWeight: 800, fontSize: 16 }}>{r.name}</div>
        {r.address && <div>{r.address}</div>}
        {r.gstin && <div>GSTIN: {r.gstin}</div>}
        {r.fssai && <div>FSSAI: {r.fssai}</div>}
        <div style={{ fontWeight: 700, marginTop: 4 }}>
          {r.gstin ? 'Tax Invoice' : 'Bill'}{bill.billNo ? ` No. ${bill.billNo}` : ''}
        </div>
        <div>
          {bill.tableNumber === undefined ? '' : `Table ${bill.tableNumber}`}{bill.area ? ` · ${bill.area}` : ''}{bill.tableNumber === undefined ? '' : ' · '}{new Date(bill.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
        </div>
        {cameAt(bill) && <div>Came: {cameAt(bill)}</div>}
        {bill.guestPhone && <div>Mobile: {bill.guestPhone}</div>}
      </div>
      {bill.items.map((it, i) => (
        <div key={i} style={row}>
          <span>{it.quantity}× {it.name}</span>
          <span style={{ whiteSpace: 'nowrap' }}>{formatCurrency(it.price * it.quantity)}</span>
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
        {bill.payMode && <div style={{ ...row, fontSize: 12, color: 'var(--muted, #5C5148)' }}><span>Paid by</span><span style={{ textAlign: 'right', paddingLeft: 12 }}>{paidByText(bill)}</span></div>}
      </div>
      <div style={{ textAlign: 'center', marginTop: 10, fontSize: 12, color: 'var(--faint, #8C8073)' }}>Thank you, visit again!</div>
    </div>
  );
}

// Under the Print button of a finished bill.
export function PrinterLink() {
  const { user } = useAuth();
  if (user?.role === 'waiter') return null; // the printer is set up at the counter
  return <Link to={user?.role === 'admin' ? '/admin/printer' : '/chef/printer'} style={{ display: 'block', textAlign: 'center', padding: '12px 0 0', fontSize: 15, color: 'var(--muted, #5C5148)' }}>Set up the printer</Link>;
}
