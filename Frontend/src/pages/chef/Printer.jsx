import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { BillPrint } from '../../components/BillPrint';
import { autoPrint, printBill } from '../../utils/printBill';
import { autoKot, printKot } from '../../utils/printKot';
import { seen } from '../../utils/offlineOrders';
import { Btn, C, Card, PageTitle } from '../super/ui';

const quiet = { color: C.muted, fontSize: 'var(--fs-13, 13px)' };
const code = { display: 'block', fontFamily: 'monospace', fontSize: 14, background: '#F4F3EE', color: '#1B1A17', borderRadius: 10, padding: 12, margin: '8px 0', overflowWrap: 'anywhere', userSelect: 'all' };

// Connects the bill printer of this computer: a test bill, printing by itself, and the one-time setup.
export function Printer() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [auto, setAuto] = useState(autoPrint.on);
  const [tickets, setTickets] = useState(() => autoKot.on(user.restaurant.id));
  const [copied, setCopied] = useState('');
  // Its own profile folder: Chrome ignores --kiosk-printing when it is already open with the usual one.
  const shortcut = `"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --kiosk-printing --user-data-dir="C:\\TMC-Counter" ${window.location.origin}/login`;
  const test = {
    restaurant: seen(user.restaurant.id).info || { name: user.restaurant.name },
    billNo: 'TEST',
    date: new Date(),
    items: [{ name: 'Test dish', quantity: 1, price: 105 }, { name: 'A dish with a long name, to check the paper width', quantity: 2, price: 1050 }],
    totalAmount: 2205,
    discount: 0,
    payable: 2205,
  };
  const pick = (on) => {
    autoPrint.set(on);
    setAuto(on);
  };
  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: pathname.startsWith('/haiku') ? 16 : 0, color: C.ink }}>
      <PageTitle title="Printer" subtitle="Choose what this computer prints. Every computer has its own setting." />
      <Card style={{ marginBottom: 14 }}>
        <h2 style={{ margin: 0, fontSize: 'inherit', fontWeight: 700 }}>Print by itself</h2>
        <div style={quiet}>To save paper, turn off what you don't need. You can still print a bill or a KOT by hand in Payments.</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, fontWeight: 700, cursor: 'pointer' }}>
          <input type="checkbox" checked={auto} onChange={(e) => pick(e.target.checked)} style={{ width: 22, height: 22, margin: 0, flexShrink: 0 }} />
          Bill, after payment
        </label>
        <div style={quiet}>Only at the counter. Bills that waiters print from their phones come out here too, so keep this on if waiters print.</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, marginTop: 10, fontWeight: 700, cursor: 'pointer' }}>
          <input type="checkbox" checked={tickets} onChange={(e) => { autoKot.set(e.target.checked && user.restaurant.id); setTickets(e.target.checked); }} style={{ width: 22, height: 22, margin: 0, flexShrink: 0 }} />
          KOT (kitchen ticket), when an order is confirmed
        </label>
        <div style={quiet}>On one computer only. It works on every page, and prints what it missed while the internet was off.</div>
      </Card>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'start' }}>
        <Card style={{ flex: '1 1 320px' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 'inherit', fontWeight: 700 }}>Set up once (Windows)</h2>
          <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 10 }}>
            <li>Connect the printer by USB, switch it on, and install its driver.</li>
            <li>In Windows Settings, open Printers. Make it the default printer, with 80 mm paper and auto cut.</li>
            <li>
              On the desktop, right-click, choose New, then Shortcut, and paste this:
              <code style={code}>{shortcut}</code>
              <Btn onClick={() => navigator.clipboard.writeText(shortcut).then(() => setCopied('Copied'), () => setCopied('Could not copy. Select the text and copy it.'))} style={{ minHeight: 44 }}>Copy</Btn>
              <span role="status" style={{ ...quiet, marginLeft: 10 }}>{copied}</span>
            </li>
            <li>Open the website from this shortcut and sign in. Bills now print without asking.</li>
            <li>Open this page there, print the test bill and the test ticket, and turn on printing by itself.</li>
          </ol>
        </Card>
        <Card style={{ flex: '1 1 260px' }}>
          <BillPrint bill={test} mark="TEST, NOT A BILL" />
          <Btn kind="dark" onClick={() => printBill()} style={{ minHeight: 48, width: '100%', marginTop: 16 }}>Print test bill</Btn>
          <Btn onClick={() => printKot({ _id: '000000', createdAt: new Date(), orderNo: 'TEST', table: { tableNumber: 'TEST' }, items: test.items.map((it) => ({ ...it, note: 'Test, do not cook' })) }, user.restaurant.name)} style={{ minHeight: 48, width: '100%', marginTop: 10 }}>Print test ticket</Btn>
        </Card>
      </div>
    </div>
  );
}
