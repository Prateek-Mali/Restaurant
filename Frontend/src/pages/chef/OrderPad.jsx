import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import menuService from '../../services/menuService';
import tableService from '../../services/tableService';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { useNarrow } from '../../hooks/useNarrow';
import { formatCurrency } from '../../utils/formatCurrency';
import { say } from '../../utils/say';
import { remember, seen, sendOrder } from '../../utils/offlineOrders';
import { useHappyMenu } from '../../hooks/useHappyMenu';
import { Problem } from '../../components/Problem';
import { DishNote } from '../../components/customer/DishNote';
import { OptionPicker } from '../../components/customer/OptionPicker';
import { D } from '../../components/tmc/Customer';
import { StaffButton } from '../../components/tmc/Staff';
import { Empty, ErrorLine, IconBox, IconInput, PageHead, Panel, Segments, col, page, plainInput, small } from '../../components/tmc/Admin';
import { Payments } from './Payments';
import { BillLine, DishGrid, SeeBar, row, tableName } from './QuickBillTmc';

// One table: take its order (the Quick bill screen, but it goes to the kitchen), or switch to its bill and take the payment.
// The side is in the address (?bill=1), so a refresh and the Bill button of the tables screen open the right one.
// Opened from the tables screen. Classic uses the customer menu instead.
export function OrderPad() {
  const { tableId } = useParams();
  const { user } = useAuth();
  const rid = user.restaurant.id;
  const navigate = useNavigate();
  const inAdmin = useLocation().pathname.startsWith('/sonnet');
  const floor = inAdmin ? '/sonnet/floor' : '/haiku/tables';
  const narrow = useNarrow();
  const stacked = useNarrow(inAdmin ? 1120 : 870); // no room for the order beside the dishes
  const { lineList, totalQuantity, subtotal, addItem, reprice, incItem, decItem, setNote, clearCart } = useCart();
  const [tables, setTables] = useState([]);
  const [loaded, setMenu] = useState(null);
  const menu = useHappyMenu(loaded);
  useEffect(() => { if (menu) reprice(menu); }, [menu]); // eslint-disable-line react-hooks/exhaustive-deps
  const [search, setSearch] = useState('');
  const [params, setParams] = useSearchParams();
  const billing = params.has('bill');
  const [due, setDue] = useState(0);
  const [picking, setPicking] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [tries, setTries] = useState(0);

  // The cart is shared with the menu screen: start empty when the table changes.
  useEffect(() => {
    if (sessionStorage.getItem('cartTable') !== tableId) {
      clearCart();
      sessionStorage.setItem('cartTable', tableId);
    }
    let current = true; // ignore a slow answer for the table we just left
    // The menu saved on this phone opens at once (and without internet); the fresh one replaces it.
    const old = seen(rid);
    const saved = old.menus[old.tables.find((t) => t.tableId === tableId)?.area || ''];
    const known = saved && old.tables.some((t) => t.tableId === tableId);
    setTables(known ? old.tables : []);
    setMenu(known ? saved : null);
    setError('');
    Promise.all([tableService.getAllTables(), menuService.getMenu(tableId)])
      .then(([t, m]) => {
        if (!current) return;
        setTables(t);
        setMenu(m);
        const here = t.find((x) => x.tableId === tableId);
        if (here) remember(rid, { tables: t, menus: { [here.area || '']: m } });
      })
      .catch((err) => {
        if (!current || (known && !(err.response?.status < 500))) return; // no internet: the saved menu stays
        setMenu(null);
        setError('Could not load the menu. Check the internet and try again.');
      });
    return () => {
      current = false;
    };
  }, [tableId, tries]); // eslint-disable-line react-hooks/exhaustive-deps

  const table = tables.find((t) => t.tableId === tableId);
  const q = search.trim().toLowerCase();
  const dishes = (menu || []).filter((m) => !q || m.name.toLowerCase().includes(q) || (m.nameHi || '').includes(q));
  const inBill = {};
  lineList.forEach((l) => (inBill[l.menuItem._id] = (inBill[l.menuItem._id] || 0) + l.quantity));

  async function send() {
    setSending(true);
    setError('');
    try {
      const { sent, refused } = await sendOrder(rid, {
        tableId,
        tableName: `Table ${table.tableNumber}${table.area ? `, ${table.area}` : ''}`,
        items: lineList.map((l) => ({ menuItem: l.menuItem._id, quantity: l.quantity, variant: l.variant, addons: l.addons, note: l.note, price: l.price })),
        bill: lineList.map((l) => ({ name: l.label, price: l.price, quantity: l.quantity })), // to bill it before it is sent
        lines: lineList.map((l) => `${l.quantity}× ${l.label}${l.note?.trim() ? ` (${l.note.trim()})` : ''}`),
      });
      if (!refused) {
        say(sent ? 'Order sent to kitchen' : 'Order saved on this phone. It goes to the kitchen when the internet is back.');
        clearCart();
        navigate(floor);
        window.scrollTo(0, 0); // not sent yet? OfflineOrders says so at the top and keeps trying
        return;
      }
      setError(refused);
    } catch {
      setError('Could not save the order on this phone. Please try again.');
    }
    setSending(false);
  }

  return (
    <div style={{ ...page, padding: inAdmin ? `0 0 ${stacked ? 60 : 0}px` : narrow ? '18px 14px 140px' : `24px 24px ${stacked ? 90 : 32}px`, boxSizing: 'border-box' }}>
      <PageHead title={billing ? `${table ? tableName(table) : 'Table'} bill` : 'Take order'} sub={billing ? 'Take the payment here' : 'Tap dishes to add them'}>
        <StaffButton kind="second" icon="back" onClick={() => navigate(floor)}>Tables</StaffButton>
      </PageHead>
      <div role="group" aria-label="Order or bill" style={{ maxWidth: 520 }}>
        <Segments value={billing ? 'bill' : 'order'} onChange={(side) => setParams(side === 'bill' ? { bill: '1' } : {}, { replace: true })} options={[['order', 'Order', 'take-order'], ['bill', due > 0 ? `Bill ${formatCurrency(due)}` : 'Bill', 'bill']]} />
      </div>

      {/* Always there, so the switch can show the amount. */}
      <div style={{ display: billing ? 'block' : 'none' }}>
        {totalQuantity > 0 && (
          <Problem style={{ maxWidth: 520, boxSizing: 'border-box' }}>
            {totalQuantity} {totalQuantity === 1 ? 'dish is' : 'dishes are'} not sent to the kitchen yet, so not on this bill. Open Order to send {totalQuantity === 1 ? 'it' : 'them'}.
          </Problem>
        )}
        <Payments only={tableId} onDue={setDue} onPaid={() => navigate(floor)} />
      </div>

      {billing ? null : !menu || !table ? (
        <Panel>{error ? <Problem onRetry={() => setTries(tries + 1)} style={{ margin: 0 }}>{error}</Problem> : <Empty>{menu ? 'This table is not in your restaurant. To order here as a customer, sign out first.' : 'Loading the menu…'}</Empty>}</Panel>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
          <div style={{ ...col, gap: 14, flex: '1 1 480px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <IconInput icon="table" style={{ flex: '1 1 220px' }}>
                <span style={{ fontWeight: 600, color: D.ink, whiteSpace: 'nowrap' }}>Order for:</span>
                <select className="tmc-bare" aria-label="Order for this table" value={tableId} onChange={(e) => navigate(`${floor}/${e.target.value}`, { replace: true })} style={{ ...plainInput, fontWeight: 600 }}>
                  {tables.map((t) => <option key={t._id} value={t.tableId}>{tableName(t)}{tableName(t) === 'Takeaway' ? ` (T${t.tableNumber})` : ''}</option>)}
                </select>
              </IconInput>
              <IconInput icon="search" style={{ flex: '2 1 240px' }}>
                <input className="tmc-bare" type="search" aria-label="Search dish" placeholder="Search dish" value={search} onChange={(e) => setSearch(e.target.value)} style={plainInput} />
              </IconInput>
            </div>
            <DishGrid {...{ dishes, inBill }} onDish={(m) => (m.variants?.length || m.addons?.length ? setPicking(m) : addItem(m))} />
          </div>

          <Panel id="pad-order" aria-label="Order" style={{ flex: '1 1 320px', maxWidth: stacked ? 'none' : 380, scrollMarginTop: 80, ...(stacked ? null : { position: 'sticky', top: inAdmin ? 16 : 90, maxHeight: `calc(100vh - ${inAdmin ? 32 : 106}px)`, overflowY: 'auto' }) }}>
            <div style={{ ...row, justifyContent: 'flex-start' }}>
              <IconBox icon="take-order" />
              <h2 style={{ margin: 0, flex: 1, minWidth: 0, fontWeight: 700, fontSize: 21, lineHeight: 1.2 }}>{tableName(table)} order</h2>
              <span style={{ ...small, whiteSpace: 'nowrap' }}>{totalQuantity} {totalQuantity === 1 ? 'item' : 'items'}</span>
            </div>
            {!lineList.length && <Empty>Tap dishes to add them.</Empty>}
            {lineList.map((l) => (
              <div key={l.key} style={col}>
                <BillLine name={l.label} url={l.menuItem.imageUrl} price={l.price} quantity={l.quantity} onLess={() => decItem(l.key)} onMore={() => incItem(l.key)} />
                <DishNote dish={l.label} value={l.note} onChange={(note) => setNote(l.key, note)} />
              </div>
            ))}
            <div style={{ ...row, borderTop: `1.5px dashed ${D.bd}`, paddingTop: 14, fontWeight: 700 }}>
              <span style={{ fontSize: 21 }}>Total</span>
              <span style={{ fontSize: 28, fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(subtotal)}</span>
            </div>
            <StaffButton kind="kitchen" icon="kitchen" disabled={!lineList.length || sending} onClick={send}>{sending ? 'Sending…' : 'Send to kitchen'}</StaffButton>
            <ErrorLine>{error}</ErrorLine>
          </Panel>
        </div>
      )}

      {!billing && menu && table && stacked && totalQuantity > 0 && <SeeBar count={totalQuantity} amount={subtotal} label="See order" target="pad-order" above={narrow && !inAdmin} />}
      {picking && (
        <OptionPicker
          item={picking}
          buttonLabel="Add to order"
          onClose={() => setPicking(null)}
          onAdd={(item, choice, qty = 1) => {
            for (let n = 0; n < qty; n++) addItem(item, choice);
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}
