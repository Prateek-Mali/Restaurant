import { OldPrice } from '../../components/OldPrice';
import { Guests } from '../../components/chef/Guests';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { halfTaxOf, rateOf } from '../../utils/gst';
import { formatCurrency } from '../../utils/formatCurrency';
import { CashChange } from '../../components/chef/CashChange';
import { PAY_MODES } from '../../utils/payment';
import { isTakeaway } from '../../utils/quickBill';
import { useNarrow } from '../../hooks/useNarrow';
import { D, bare, VegMarkNew, thumb } from '../../components/tmc/Customer';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { IconButton, StaffButton } from '../../components/tmc/Staff';
import { AMBER, Empty, ErrorLine, GREEN, IconBox, IconInput, PageHead, Panel, Pill, RED, Segments, col, page, plainInput, small } from '../../components/tmc/Admin';

export const tableName = (t) => (isTakeaway(t) ? 'Takeaway' : `Table ${t?.tableNumber}${t?.area ? `, ${t.area}` : ''}`);
const hide = (e) => (e.currentTarget.style.visibility = 'hidden');
export const row = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 };
const step = { ...bare, width: 40, height: 44, display: 'grid', placeItems: 'center' };

function Photo({ url, w, h, r }) {
  return (
    <span style={{ width: w, height: h, borderRadius: r, overflow: 'hidden', background: D.soft, flexShrink: 0, display: 'block' }}>
      {url && <img key={url} src={thumb(url)} alt="" loading="lazy" onError={hide} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
    </span>
  );
}

// Dish cards: photo, name and price; a dark ring and a number once it is picked. Also used by OrderPad.
export function DishGrid({ dishes, inBill, onDish }) {
  return (
    <>
      {!dishes.length && <Empty>No dish with this name.</Empty>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(150px, 45%), 1fr))', gap: 12 }}>
        {dishes.map((m) => {
          const n = inBill[m._id];
          return (
            <button key={m._id} type="button" onClick={() => onDish(m)} style={{ ...bare, position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '12px 8px 14px', borderRadius: 18, background: '#FFFFFF', color: D.ink, boxShadow: `inset 0 0 0 ${n ? `2px ${D.ink}` : `1px ${D.line}`}` }}>
              <Photo url={m.imageUrl} w={86} h={92} r={14} />
              {n && <span aria-label={`${n} in the bill`} style={{ position: 'absolute', right: 10, top: 10, minWidth: 30, height: 30, padding: '0 6px', boxSizing: 'border-box', borderRadius: 15, display: 'grid', placeItems: 'center', background: D.ink, color: '#FFFFFF', fontWeight: 700, fontSize: 16 }}>{n}</span>}
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minHeight: 44, fontWeight: 600, lineHeight: 1.2, textAlign: 'left' }}><VegMarkNew isVeg={m.isVeg} />{m.name}</span>
              <span style={{ fontWeight: 700 }}>{m.variants?.length ? `${formatCurrency(Math.min(...m.variants.map((v) => v.price)))} onwards` : formatCurrency(m.price)}<OldPrice item={m} /></span>
            </button>
          );
        })}
      </div>
    </>
  );
}

export function BillLine({ name, url, price, quantity, onLess, onMore }) {
  return (
    <div style={row}>
      <Photo url={url} w={40} h={46} r={9} />
      <span style={{ ...col, flex: 1, lineHeight: 1.3 }}>
        <span style={{ fontWeight: 600 }}>{name}</span>
        <span style={small}>{formatCurrency(price * quantity)}</span>
      </span>
      <span style={{ display: 'flex', alignItems: 'center', borderRadius: 12, background: D.linen, flexShrink: 0 }}>
        <button type="button" aria-label={`One less ${name}`} onClick={onLess} style={step}><TmcIcon name="less" size={17} stroke={2.2} /></button>
        <b style={{ minWidth: 18, textAlign: 'center' }}>{quantity}</b>
        <button type="button" aria-label={`One more ${name}`} onClick={onMore} style={step}><TmcIcon name="add" size={17} stroke={2.2} /></button>
      </span>
    </div>
  );
}

// Bar at the bottom of a phone that jumps to the bill. above: leave room for the bottom menu.
export function SeeBar({ count, amount, label, target, above }) {
  return (
    <button type="button" className="see-bar" onClick={() => document.getElementById(target).scrollIntoView({ block: 'start' })} style={{ ...bare, position: 'fixed', right: 14, bottom: `calc(${above ? 68 : 12}px + env(safe-area-inset-bottom))`, zIndex: 35, ...row, minHeight: 52, padding: '0 16px', borderRadius: 14, background: D.brass, color: '#1B1A17', fontWeight: 700 }}>
      <span>{count} {count === 1 ? 'item' : 'items'}, {formatCurrency(amount)}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{label}<TmcIcon name="next" size={18} /></span>
    </button>
  );
}

// Quick bill screen of the 2nd design. QuickBill.jsx holds the data, the saving and the upload.
export function QuickBillTmc({ cache, table, dishes, lines, search, setSearch, onTable, onDish, changeQty, disc, setDisc, total, off, payMode, setPayMode, guests, setGuests, online, waiting, menuNote, failed, onRetry, onRemove, onPaid, error }) {
  const narrow = useNarrow();
  const inAdmin = useLocation().pathname.startsWith('/sonnet'); // the admin frame has its own margins and no bottom menu
  const stacked = useNarrow(inAdmin ? 1120 : 870); // no room for the bill beside the dishes
  const [discOpen, setDiscOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const inBill = {};
  lines.forEach((l) => (inBill[l.menuItem] = (inBill[l.menuItem] || 0) + l.quantity));
  const photos = Object.fromEntries((cache?.menu || []).map((m) => [m._id, m.imageUrl]));
  const pay = total - off;
  const rate = rateOf(cache?.info);
  const gst = 2 * halfTaxOf(pay, rate); // menu prices already include it, same as the printed bill
  const bills = (n) => `${n} ${n === 1 ? 'bill' : 'bills'}`;

  return (
    <div style={{ ...page, padding: inAdmin ? `0 0 ${stacked ? 60 : 0}px` : narrow ? '18px 14px 90px' : `24px 24px ${stacked ? 90 : 32}px`, boxSizing: 'border-box' }}>
      <PageHead title={inAdmin ? 'Bills' : 'Quick bill'} sub="Tap dishes to make a bill">
        <Pill icon="offline" color={online ? GREEN : AMBER}>{online ? 'Works without internet' : 'No internet, bills are saved here'}</Pill>
      </PageHead>

      {failed.length > 0 && (
        <Panel icon="problem" title="These bills could not be uploaded">
          <span style={small}>Note them down, then remove them.</span>
          {failed.map((b) => (
            <div key={b.clientId} style={row}>
              <span style={{ minWidth: 0 }}><b>{b.offlineNo}</b> {b.lines.map((l) => `${l.quantity}× ${l.name}`).join(', ')}<span style={{ display: 'block', color: RED }}>{b.error}</span></span>
              <StaffButton kind="second" onClick={() => onRetry(b.clientId)}>Try again</StaffButton>
              <StaffButton kind="sayno" onClick={() => onRemove(b.clientId)}>Remove</StaffButton>
            </div>
          ))}
        </Panel>
      )}

      {!cache ? (
        <Panel><Empty>{menuNote}</Empty><ErrorLine>{error}</ErrorLine></Panel>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
          <div style={{ ...col, gap: 14, flex: '1 1 480px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <IconInput icon="cart" style={{ flex: '1 1 220px' }}>
                <span style={{ fontWeight: 600, color: D.ink, whiteSpace: 'nowrap' }}>Bill on:</span>
                <select className="tmc-bare" aria-label="Bill on this table" value={table?._id || ''} onChange={(e) => onTable(e.target.value)} style={{ ...plainInput, fontWeight: 600 }}>
                  <option value="" disabled>Pick one</option>
                  {cache.tables.map((t) => <option key={t._id} value={t._id}>{tableName(t)}{isTakeaway(t) && t.tableNumber != null ? ` (T${t.tableNumber})` : ''}</option>)}
                </select>
              </IconInput>
              <IconInput icon="search" style={{ flex: '2 1 240px' }}>
                <input className="tmc-bare" type="search" aria-label="Search dish" placeholder="Search dish" value={search} onChange={(e) => setSearch(e.target.value)} style={plainInput} />
              </IconInput>
            </div>

            {table ? <DishGrid {...{ dishes, inBill, onDish }} /> : (
              <Panel>
                <b style={{ fontSize: 19 }}>Who is this bill for?</b>
                <span style={small}>Tap Takeaway, or pick a table above. Then the dishes show.</span>
                <StaffButton kind="kitchen" icon="cart" onClick={() => onTable(cache.tables[0]._id)}>Takeaway</StaffButton>
              </Panel>
            )}
            <span style={small}>Menu saved {new Date(cache.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
          </div>

          <Panel id="qb-bill" aria-label="Bill" style={{ flex: '1 1 320px', maxWidth: stacked ? 'none' : 380, scrollMarginTop: 80, ...(stacked ? null : { position: 'sticky', top: inAdmin ? 16 : 90, maxHeight: `calc(100vh - ${inAdmin ? 32 : 106}px)`, overflowY: 'auto' }) }}>
            <div style={{ ...row, justifyContent: 'flex-start' }}>
              <IconBox icon="cart" />
              <h2 style={{ margin: 0, flex: 1, minWidth: 0, fontWeight: 700, fontSize: 21, lineHeight: 1.2 }}>{table ? `${tableName(table)} bill` : 'Bill'}</h2>
              <span style={{ ...small, whiteSpace: 'nowrap' }}>{count} {count === 1 ? 'item' : 'items'}</span>
            </div>
            {!lines.length && <Empty>{table ? 'Tap dishes to add them.' : 'First pick Takeaway or a table.'}</Empty>}
            {lines.map((l) => <BillLine key={l.key} name={l.name} url={photos[l.menuItem]} price={l.price} quantity={l.quantity} onLess={() => changeQty(l.key, -1)} onMore={() => changeQty(l.key, 1)} />)}

            <div style={{ ...col, gap: 10, borderTop: `1.5px dashed ${D.bd}`, paddingTop: 14 }}>
              <div style={row}><span>Item total</span><span>{formatCurrency(total)}</span></div>
              <div style={row}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><TmcIcon name="discount" size={18} />Discount</span>
                {discOpen || disc.value ? (
                  <span style={{ display: 'flex', gap: 6 }}>
                    <input type="number" min="0" step="any" autoFocus={discOpen} aria-label="Discount" placeholder="0" value={disc.value} onChange={(e) => setDisc({ ...disc, value: e.target.value })} style={{ width: 72, padding: '0 10px', boxSizing: 'border-box', fontSize: 17 }} />
                    <select aria-label="Discount in" value={disc.type} onChange={(e) => setDisc({ ...disc, type: e.target.value })} style={{ width: 54, padding: '0 6px', fontSize: 17 }}>
                      <option value="amount">₹</option>
                      <option value="percent">%</option>
                    </select>
                    <IconButton icon="close" label="Remove discount" onClick={() => { setDisc({ ...disc, value: '' }); setDiscOpen(false); }} />
                  </span>
                ) : (
                  <StaffButton kind="quiet" icon="add" onClick={() => setDiscOpen(true)}>Add</StaffButton>
                )}
              </div>
              {off > 0 && <div style={{ ...row, color: GREEN, fontWeight: 600 }}><span>You take off</span><span>− {formatCurrency(off)}</span></div>}
              {rate > 0 && <div style={row}><span>GST {rate}% (included)</span><span>{formatCurrency(gst)}</span></div>}
              <div style={{ ...row, fontWeight: 700 }}><span style={{ fontSize: 21 }}>Total</span><span style={{ fontSize: 28, fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(pay)}</span></div>
            </div>

            <Guests value={guests} onChange={setGuests} />
            <Segments options={PAY_MODES.map(([mode, label]) => [mode, label, mode])} value={payMode} onChange={setPayMode} />
            {payMode === 'cash' && lines.length > 0 && <CashChange due={total - off} />}
            <StaffButton kind="kitchen" icon="print" disabled={!lines.length} onClick={() => { setDiscOpen(false); onPaid(); }}>Paid, make bill</StaffButton>
            <ErrorLine>{error}</ErrorLine>

            {waiting.length > 0 && (
              <div style={{ ...col, gap: 8, borderRadius: 12, background: D.soft, padding: '6px 12px' }}>
                <button type="button" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)} style={{ ...bare, display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, color: AMBER, fontWeight: 600, textAlign: 'left' }}>
                  <TmcIcon name="offline" size={22} />
                  <span style={{ flex: 1 }}>{bills(waiting.length)} {waiting.length === 1 ? 'waits' : 'wait'} to upload</span>
                  {listOpen ? 'Close' : 'See list'}
                </button>
                {listOpen && waiting.map((b) => (
                  <span key={b.clientId} style={{ fontSize: 16, paddingBottom: 6 }}><b>{b.offlineNo}</b> {b.lines.map((l) => `${l.quantity}× ${l.name}`).join(', ')}</span>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {stacked && count > 0 && <SeeBar {...{ count }} amount={pay} label="See bill" target="qb-bill" above={narrow && !inAdmin} />}
    </div>
  );
}
