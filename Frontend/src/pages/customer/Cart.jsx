import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import orderService from '../../services/orderService';
import menuService from '../../services/menuService';
import { withHappy } from '../../utils/happyHour';
import tableService from '../../services/tableService';
import { useCart } from '../../hooks/useCart';
import { useActiveOrder } from '../../hooks/useActiveOrder';
import { AskCode } from '../../components/customer/TableCode';
import { CustomerHeader } from '../../components/layout/CustomerHeader';
import { CartLineItem } from '../../components/customer/CartLineItem';
import { OptionPicker } from '../../components/customer/OptionPicker';
import { formatCurrency } from '../../utils/formatCurrency';
import { getBestLocation, locationHelp } from '../../utils/location';
import { PhoneCheck } from '../../components/customer/PhoneCheck';
import { useAuth } from '../../hooks/useAuth';
import { useIsNew } from '../../hooks/useLook';
import { MainButton, SecondButton } from '../../components/tmc/Customer';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { apiMessage } from '../../utils/apiMessage';
import { TapTips } from '../../components/customer/TapTips';
import { usePlace } from '../../utils/outside';

// This cart's own id, kept until the order is in. If the reply is lost on bad internet, the next tap sends
// the same id and the server does not make a second order. After 5 minutes it is taken as a new round.
function sendId(tableId) {
  const key = `sendId:${tableId}`;
  const [id, at] = (sessionStorage.getItem(key) || '').split('|');
  if (id && Date.now() - at < 5 * 60000) return id;
  const fresh = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem(key, `${fresh}|${Date.now()}`);
  return fresh;
}

export function Cart() {
  const { id: tableId, outside, menu, pickup } = usePlace();
  const navigate = useNavigate();
  const { lineList, subtotal, addItem, reprice, incItem, decItem, setNote, removeItem, clearCart } = useCart();
  const [editing, setEditing] = useState(null); // cart line whose size/add-ons are being changed
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');
  const [askPhone, setAskPhone] = useState(false); // this restaurant checks mobile numbers first
  const { user } = useAuth();
  const staff = !outside && Boolean(user?.restaurant); // a waiter ordering for a table
  const isNew = useIsNew();
  const { me, reload } = useActiveOrder(outside ? undefined : tableId);
  const [code, setCode] = useState('');

  async function handlePlaceOrder() {
    if (outside) return navigate(pickup); // name, pickup time, then UPI
    setPlacing(true);
    setError('');
    let noLocation;
    try {
      // Only for restaurants that turned on the location check (staff are not checked by the server).
      const { table } = await tableService.resolveTable(tableId).then((t) => ({ table: t })).catch(() => ({ table: null }));
      let location;
      if (table?.needsLocation && !staff) {
        location = await getBestLocation().catch((err) => { noLocation = err; });
      }
      const order = await orderService.placeOrder({
        tableId,
        sendId: sendId(tableId),
        location,
        code: me.needCode && !staff ? code : undefined,
        phoneToken: localStorage.getItem('phoneToken') || undefined,
        items: lineList.map((l) => ({ menuItem: l.menuItem._id, quantity: l.quantity, variant: l.variant, addons: l.addons, note: l.note, price: l.price })),
      });
      if (sessionStorage.getItem('otpDemo')) localStorage.removeItem('phoneToken'); // demo without SMS: ask again next time
      sessionStorage.removeItem(`sendId:${tableId}`);
      clearCart();
      if (staff) return navigate('/haiku/tables'); // sent to the kitchen; back to the floor
      localStorage.setItem(`order:${tableId}`, order._id);
      navigate(`/menu/${tableId}/status`);
    } catch (err) {
      if (err.response?.data?.code === 'PHONE_NEEDED') return setAskPhone(true);
      if (err.response?.data?.code === 'PRICE_CHANGED') await menuService.getMenu(tableId).then((m) => reprice(withHappy(m))).catch(() => {}); // the total on screen becomes the real one
      reload(); // someone at the table may have ordered first: then ask for the code
      setError(noLocation && err.response?.data?.code === 'LOCATION_NEEDED' ? locationHelp(noLocation) : apiMessage(err, 'Could not place order. Please try again.'));
    } finally {
      setPlacing(false);
    }
  }

  const under = 'This is the full amount to pay';
  const next = outside ? 'Choose pickup time' : 'Place order';

  return (
    <div style={{ [isNew ? 'height' : 'minHeight']: isNew ? '100dvh' : '100vh', display: 'flex', flexDirection: 'column', background: isNew ? '#FFFFFF' : 'var(--bg, #FFFBF5)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
      <CustomerHeader title="Your cart" onBack={() => navigate(menu)} />

      {lineList.length === 0 ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: '0 40px', textAlign: 'center' }}>
          <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="var(--faint, #A8A29E)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 7h14l-1 13H6L5 7zM9 7V6a3 3 0 0 1 6 0v1M9 11a3 3 0 0 0 6 0" /></svg>
          <div style={{ fontWeight: 600, fontSize: 18, color: 'var(--text, #1F1A17)' }}>Your cart is empty</div>
          <div style={{ fontSize: 14, color: 'var(--muted, #6B6259)' }}>Add a few dishes from the menu to get started.</div>
          {isNew ? <SecondButton onClick={() => navigate(menu)} style={{ marginTop: 6, maxWidth: 260 }}>Back to menu</SecondButton> : <button
            onClick={() => navigate(menu)}
            style={{ marginTop: 6, height: 48, padding: '0 22px', background: '#FFFFFF', color: 'var(--text, #1F1A17)', border: '1px solid var(--border-strong, #D6CCBF)', borderRadius: 12, fontWeight: 500, fontSize: 15.5, cursor: 'pointer', fontFamily: 'inherit' }}
          >
            Browse menu
          </button>}
        </div>
      ) : (
        <>
          <div style={{ flex: 1, overflowY: 'auto', padding: isNew ? '4px 18px 16px' : '16px 18px 12px', boxSizing: 'border-box' }}>
            {lineList.map((line) => (
              <CartLineItem key={line.key} line={line} onInc={incItem} onDec={decItem} onNote={setNote} onRemove={removeItem} onEdit={setEditing} />
            ))}

            {isNew ? (
              <button type="button" onClick={() => navigate(menu)} style={{ font: 'inherit', fontWeight: 600, border: 0, background: 'transparent', color: 'var(--text, #1B1A17)', minHeight: 52, padding: 0, display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}>
                <TmcIcon name="add" size={19} stroke={2} />
                Add more dishes
              </button>
            ) : <div style={{ marginTop: 6, padding: 16, background: '#FFFFFF', border: '1px solid var(--border, #EDE6DC)', borderRadius: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14.5, color: 'var(--muted, #57534E)' }}>
                <span>Items</span>
                <span>{lineList.reduce((n, l) => n + l.quantity, 0)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: 17, color: 'var(--text, #1F1A17)', paddingTop: 8, borderTop: '1px dashed var(--border, #E2D9CD)' }}>
                <span>Item total</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--muted, #6B6259)' }}>{under}.</div>
            </div>}

            {me.needCode && !staff && <AskCode value={code} onChange={setCode} />}
            {error && <div role="alert" style={{ marginTop: 12, fontSize: 14, color: 'var(--accent-dark, #B91C1C)', fontWeight: 500 }}>{error}</div>}
          </div>

          <div style={{ flexShrink: 0, padding: isNew ? '14px 18px 18px' : '14px 20px 28px', boxSizing: 'border-box', background: isNew ? '#FFFFFF' : 'var(--bg, #FFFBF5)', borderTop: '1px solid var(--border, #EDE6DC)' }}>
            {isNew ? (
              <>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12, color: 'var(--text, #1B1A17)' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 18 }}>Item total</div>
                  <div style={{ color: 'var(--muted, #57534B)', fontSize: 16 }}>{under}</div>
                </div>
                <strong style={{ fontSize: 22 }}>{formatCurrency(subtotal)}</strong>
              </div>
              <MainButton tip="place" disabled={placing} onClick={handlePlaceOrder}>
                {placing ? (staff ? 'Sending…' : 'Checking location & placing order…') : staff ? 'Send to kitchen' : next}
              </MainButton>
              </>
            ) : <div
              onClick={placing ? undefined : handlePlaceOrder}
              style={{
                background: placing ? 'var(--border, #EDE6DC)' : 'var(--accent, #DC2626)',
                color: placing ? 'var(--muted, #6B6259)' : '#fff',
                textAlign: 'center',
                padding: 16,
                borderRadius: 12,
                fontWeight: 600,
                fontSize: 17,
                cursor: placing ? 'default' : 'pointer',
              }}
            >
              {placing ? (staff ? 'Sending…' : 'Checking location & placing order…') : `${staff ? 'Send to kitchen' : next} · ${formatCurrency(subtotal)}`}
            </div>}
          </div>
        </>
      )}
      {isNew && !outside && !staff && lineList.length > 0 && !placing && !askPhone && !editing && <TapTips tableId={tableId} tips={['qty', 'place']} />}
      {askPhone && (
        <PhoneCheck
          tableId={tableId}
          onClose={() => setAskPhone(false)}
          onDone={(token) => {
            localStorage.setItem('phoneToken', token);
            setAskPhone(false);
            handlePlaceOrder();
          }}
        />
      )}
      {editing && (
        <OptionPicker
          item={editing.menuItem}
          lang={localStorage.getItem('menuLang') || 'en'}
          initial={{ variant: editing.variant, addons: editing.addons }}
          buttonLabel="Update"
          onClose={() => setEditing(null)}
          onAdd={(d, choice) => {
            addItem(d, choice, editing.key);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
