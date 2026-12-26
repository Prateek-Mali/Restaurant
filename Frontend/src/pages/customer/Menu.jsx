import { receiptText } from '../../utils/receipt';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import menuService from '../../services/menuService';
import tableService from '../../services/tableService';
import { useCart } from '../../hooks/useCart';
import { useAuth } from '../../hooks/useAuth';
import { useActiveOrder } from '../../hooks/useActiveOrder';
import { useMenuTaxonomy, getSections, getGroups } from '../../hooks/useMenuTaxonomy';
import { CustomerHeader } from '../../components/layout/CustomerHeader';
import { CategoryTabs } from '../../components/customer/CategoryTabs';
import { MenuItemCard, VegMark } from '../../components/customer/MenuItemCard';
import { CartSummaryBar } from '../../components/customer/CartSummaryBar';
import { ActiveOrderBanner } from '../../components/customer/ActiveOrderBanner';
import { OutsideBar } from '../../components/customer/OutsideBar';
import { usePlace } from '../../utils/outside';
import { OptionPicker } from '../../components/customer/OptionPicker';
import { lineKey } from '../../context/CartContext';
import { applyTheme } from '../../utils/theme';
import { getBestLocation, locationHelp } from '../../utils/location';
import { useIsNew } from '../../hooks/useLook';
import { MenuList, MenuLoading } from '../../components/tmc/MenuList';
import { D, bare, CallWaiterButton, BrowseButton, BrowseRow, Sheet, WaiterChoices, VegMarkNew } from '../../components/tmc/Customer';
import { useHappyMenu } from '../../hooks/useHappyMenu';
import { HowItWorks } from '../../components/customer/HowItWorks';
import { HappyBanner } from '../../components/customer/HappyBanner';
import { Problem } from '../../components/Problem';
import { apiMessage, wrongLink } from '../../utils/apiMessage';

// The customer's menu: at a table, or from outside to pick the food up (usePlace).
export function Menu() {
  const { id: tableId, outside, site, menu, cart } = usePlace();
  const navigate = useNavigate();
  const { lineList, totalQuantity, subtotal, addItem, reprice, incItem, decItem, clearCart } = useCart();
  const { hasActiveOrder, latestStatus, total, me, loading: orderLoading } = useActiveOrder(outside ? undefined : tableId);
  const { taxonomy, loading: taxonomyLoading, failed: taxonomyFailed, reload: reloadTaxonomy } = useMenuTaxonomy(tableId);
  const { user: signedIn } = useAuth();
  const user = outside ? null : signedIn; // staff looking at their own website are visitors there
  const isNew = useIsNew();
  const [browsing, setBrowsing] = useState(false); // New look: Browse sheet open
  const [badPhotos, setBadPhotos] = useState(() => new Set()); // dishes whose photo link is dead
  const goTo = useRef(null); // New look: scrolls the menu to a group

  const [table, setTable] = useState(null);
  const [loaded, setItems] = useState([]);
  const items = useHappyMenu(loaded);
  useEffect(() => reprice(items), [items]); // eslint-disable-line react-hooks/exhaustive-deps
  const [selection, setSelection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false); // did not load: "Try again" can help
  const [search, setSearch] = useState('');
  const [picking, setPicking] = useState(null); // dish whose size/add-on sheet is open
  const [vegOnly, setVegOnly] = useState(false);
  const location = useLocation();
  const [calling, setCalling] = useState(Boolean(location.state?.call)); // "Call waiter" sheet open (also from the order screen)
  const [callMsg, setCallMsg] = useState('');
  const [callPicked, setCallPicked] = useState(null); // TMC look: the tile the customer tapped
  const [where, setWhere] = useState(null); // location warning: null = fine / not checked
  const [lang, setLang] = useState(() => localStorage.getItem('menuLang') || 'en');
  function switchLang(next) {
    setLang(next);
    localStorage.setItem('menuLang', next);
  }

  // The short tutorial: once for every scan (a scan opens a new tab), not again on a refresh.
  const [tour, setTour] = useState(() => !sessionStorage.getItem(`tour:${tableId}`));
  function closeTour() {
    sessionStorage.setItem(`tour:${tableId}`, '1');
    setTour(false);
  }

  // The cart is shared by the whole app: empty it when moving to another table, so a
  // waiter's items for one table never show up on the next.
  useEffect(() => {
    if (sessionStorage.getItem('cartTable') !== tableId) {
      clearCart();
      sessionStorage.setItem('cartTable', tableId);
    }
  }, [tableId]); // eslint-disable-line react-hooks/exhaustive-deps

  function loadMenu() {
    setLoading(true);
    setFailed(false);
    Promise.all([tableService.resolveTable(tableId), menuService.getMenu(tableId)])
      .then(([tableData, menuItems]) => {
        setTable(tableData);
        applyTheme(tableData.theme);
        setItems(menuItems);
      })
      .catch((err) => {
        if (!wrongLink(err)) return setFailed(true);
        setError(
          outside ? 'This restaurant page is not available.' : err.response?.data?.code === 'RESTAURANT_UNAVAILABLE'
            ? 'Online ordering is not available at this restaurant right now. Please ask staff to take your order.'
            : 'This table QR code is not valid. Please ask staff for help.'
        );
      })
      .finally(() => setLoading(false));
  }
  useEffect(loadMenu, [tableId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Location check is ON: look at the phone's spot as soon as the menu opens, so a
  // far-away customer is told now, not after filling the cart. The server checks again on order.
  function checkWhere() {
    setWhere({ code: 'CHECKING', message: 'Checking that you are at the restaurant… If your phone asks, tap Allow.' });
    getBestLocation().then(
      (loc) =>
        tableService
          .checkNear(tableId, loc)
          .then((r) => setWhere(r.ok ? null : r))
          .catch(() => setWhere(null)),
      (err) => setWhere({ code: 'LOCATION_NEEDED', message: locationHelp(err) })
    );
  }
  useEffect(() => {
    if (table?.needsLocation && !user?.restaurant) checkWhere();
  }, [table?.needsLocation, user?.restaurant]); // eslint-disable-line react-hooks/exhaustive-deps

  async function callWaiter(reason) {
    if (isNew) setCallPicked(reason);
    else setCalling(false);
    try {
      await tableService.callWaiter(tableId, reason);
      setCallMsg(isNew ? 'Done. A waiter is coming to your table.' : 'Waiter called 👍 Someone is coming.');
    } catch (err) {
      setCallMsg(apiMessage(err, 'Could not call the waiter. Please wave to the staff.'));
    }
    setTimeout(() => setCallMsg(''), 5000);
  }

  // Land on the first section/group once the taxonomy arrives, rather than hardcoding
  // a starting point that could stop existing if the menu structure changes.
  useEffect(() => {
    if (!taxonomy || selection) return;
    const firstSection = getSections(taxonomy)[0]?.key;
    const firstGroup = getGroups(taxonomy, firstSection)[0]?.key;
    setSelection({ section: firstSection, group: firstGroup, subgroup: null });
  }, [taxonomy, selection]);

  if (!loading && !taxonomyLoading && !error && (failed || taxonomyFailed)) {
    const retry = () => {
      if (failed) loadMenu();
      reloadTaxonomy();
    };
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg, #FFFBF5)', padding: 24, boxSizing: 'border-box' }}>
        <Problem onRetry={retry}>Could not load the menu. Check the internet and try again{outside ? '' : ', or ask a waiter'}.</Problem>
      </div>
    );
  }

  if (loading || taxonomyLoading || (!selection && !error)) {
    if (isNew) return <MenuLoading />;
    return <div style={{ minHeight: '100vh', background: 'var(--bg, #FFFBF5)', padding: 24, fontFamily: 'var(--font, Inter), system-ui, sans-serif', color: 'var(--muted, #6B6259)' }}>Loading menu…</div>;
  }

  if (error) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg, #FFFBF5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
        <div style={{ textAlign: 'center', color: 'var(--text, #1F1A17)', fontSize: 14 }}>{error}</div>
      </div>
    );
  }

  // Paused by the admin or a waiter: customers can look but not order. Staff still can.
  const off = table.qrOrdering === false && !['admin', 'waiter', 'cashier'].includes(user?.role);
  const justPaid = !user?.restaurant && me.waitUntil; // this phone paid its bill in the last 10 minutes
  const paused = off || justPaid;
  const q = search.trim().toLowerCase();
  const filteredItems = items.filter(
    (i) =>
      (!vegOnly || i.isVeg === true) &&
      // Searching looks across the whole menu, not just the open category.
      (q
        ? `${i.name} ${i.description || ''} ${i.nameHi || ''} ${i.descriptionHi || ''}`.toLowerCase().includes(q)
        : isNew || // the New look shows the whole menu in one scroll
          (i.section === selection.section &&
            i.group === selection.group &&
            // No subgroup picked means "All" within this group.
            (!selection.subgroup || i.subgroup === selection.subgroup)))
  );


  const hasPhoto = (i) => Boolean(i.imageUrl) && !badPhotos.has(i._id);
  const noteBadPhoto = (id) => setBadPhotos((old) => (old.has(id) ? old : new Set(old).add(id)));
  const cardProps = (item) => ({
    item,
    lang,
    quantity: lineList.filter((l) => l.menuItem._id === item._id).reduce((n, l) => n + l.quantity, 0),
    onAdd: paused ? undefined : (d) => (d.variants?.length || d.addons?.length ? setPicking(d) : addItem(d)),
    onOpen: paused ? undefined : setPicking,
    onInc: () => incItem(lineKey(item)),
    onDec: () => decItem(lineKey(item)),
  });

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: isNew ? '#FFFFFF' : 'var(--bg, #FFFBF5)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
      <CustomerHeader home={site || menu} tableNumber={table.tableNumber} restaurantName={table.restaurantName} right={isNew && !user?.restaurant && !outside ? <CallWaiterButton onClick={() => setCalling(true)} /> : null} />
      {outside && <OutsideBar phone={table.phone} />}
      {hasActiveOrder && !user?.restaurant && <ActiveOrderBanner tableId={tableId} status={latestStatus} total={total} />}

      {where && (
        <div role="status" style={{ margin: '8px 18px 0', padding: '12px 14px', borderRadius: 12, fontSize: 14, lineHeight: 1.45, background: where.code === 'CHECKING' ? 'var(--soft, #F5EFE7)' : 'var(--accent-light, #FEF2F2)', color: where.code === 'CHECKING' ? 'var(--muted, #57534E)' : 'var(--accent-dark, #B91C1C)' }}>
          {where.code === 'TOO_FAR' ? (
            <>
              <b style={{ fontWeight: 600 }}>You're too far away to order.</b> You seem to be about {where.away} m from the restaurant. You can see the menu, but orders are taken only from inside. If you are inside, please ask a waiter.
            </>
          ) : (
            where.message
          )}
          {where.code !== 'CHECKING' && (
            <button onClick={checkWhere} style={{ display: 'block', marginTop: 8, padding: '7px 12px', border: '1px solid currentColor', borderRadius: 8, background: 'transparent', color: 'inherit', fontSize: 13.5, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit' }}>
              Check again
            </button>
          )}
        </div>
      )}

      {/* Staff (waiter) taking an order: one slim bar back to the tables; customer extras are hidden. */}
      {user?.restaurant && (
        <button onClick={() => navigate('/haiku/tables')} style={{ display: 'flex', alignItems: 'center', gap: 8, width: 'calc(100% - 36px)', margin: '8px 18px 0', padding: '10px 14px', border: 0, borderRadius: 12, background: 'var(--text, #1F1A17)', color: '#fff', fontFamily: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}>
          <span aria-hidden="true">←</span>
          <span style={{ flex: 1 }}>Tables</span>
          <span style={{ fontWeight: 500, opacity: 0.8 }}>Ordering for Table {table.tableNumber}</span>
        </button>
      )}

      {paused && !user?.restaurant && (
        <div style={{ margin: '8px 20px 0', padding: '12px 14px', borderRadius: 12, background: 'var(--accent-light, #FEF2F2)', color: 'var(--accent-dark, #B91C1C)', fontSize: 13, fontWeight: 600 }}>
          {off && outside ? 'Online orders are off right now. You can still see the menu. To order, please visit or call the restaurant.' : off
            ? "Ordering from the phone is turned off right now. You can still see the menu, but you can't order. Please ask a waiter to take your order."
            : `Your bill is paid, thank you!${me.paid ? ` ${receiptText(me.paid)}.` : ''} This phone can order again after ${new Date(justPaid).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Want something now? Please ask a waiter.`}
        </div>
      )}

      <HappyBanner items={items} />

      {!isNew && !q && <CategoryTabs taxonomy={taxonomy} section={selection.section} group={selection.group} subgroup={selection.subgroup} onChange={setSelection} />}

      {isNew ? (
        <div style={{ display: 'flex', gap: 8, padding: '10px 18px 6px', alignItems: 'center' }}>
          <label style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, height: 46, background: D.soft, borderRadius: 12, padding: '0 12px', color: D.mut, boxSizing: 'border-box' }}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" style={{ flexShrink: 0 }}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input className="tmc-bare" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" aria-label="Search dishes" style={{ flex: 1, minWidth: 0, height: 44, border: 0, background: 'transparent', fontSize: 16, color: D.ink, fontFamily: 'inherit', outline: 'none' }} />
          </label>
          <button type="button" onClick={() => setVegOnly(!vegOnly)} aria-pressed={vegOnly} style={{ ...bare, display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, height: 46, borderRadius: 12, padding: '0 13px', color: D.ink, background: vegOnly ? '#DCEBDD' : D.soft, flexShrink: 0 }}>
            <VegMarkNew isVeg size={16} />Veg
          </button>
          <button type="button" aria-label="Change language" onClick={() => switchLang(lang === 'hi' ? 'en' : 'hi')} style={{ ...bare, fontWeight: 600, height: 46, width: 48, borderRadius: 12, background: D.soft, color: D.ink, flexShrink: 0 }}>
            {lang === 'hi' ? 'EN' : 'हिं'}
          </button>
        </div>
      ) : (
      <div style={{ display: 'flex', gap: 8, padding: '10px 18px 6px', alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--muted, #6B6259)" strokeWidth="2" strokeLinecap="round" style={{ position: 'absolute', left: 13, top: 13 }}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dishes or Hindi name"
            aria-label="Search dishes"
            style={{ width: '100%', height: 44, boxSizing: 'border-box', padding: '0 12px 0 40px', borderRadius: 12, border: '1px solid var(--border, #E2D9CD)', background: '#fff', fontSize: 15, color: 'var(--text, #1F1A17)', fontFamily: 'inherit' }}
          />
        </div>
        <button
          onClick={() => setVegOnly(!vegOnly)}
          aria-pressed={vegOnly}
          style={{ flexShrink: 0, height: 44, display: 'flex', alignItems: 'center', gap: 6, padding: '0 12px', borderRadius: 12, border: `1px solid ${vegOnly ? 'var(--green, #15803D)' : 'var(--border, #E2D9CD)'}`, background: vegOnly ? 'var(--green-bg, #DCFCE7)' : '#fff', color: 'var(--text, #1F1A17)', fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' }}
        >
          <VegMark isVeg />Veg
        </button>
        <div style={{ flexShrink: 0, height: 44, display: 'flex', alignItems: 'center', borderRadius: 12, border: '1px solid var(--border, #E2D9CD)', background: '#fff', overflow: 'hidden', fontSize: 13.5 }}>
          {[['en', 'EN'], ['hi', 'हिं']].map(([key, label]) => (
            <div key={key} onClick={() => switchLang(key)} style={{ height: '100%', display: 'grid', placeItems: 'center', padding: '0 10px', cursor: 'pointer', background: lang === key ? 'var(--text, #1F1A17)' : 'transparent', color: lang === key ? '#fff' : 'var(--muted, #6B6259)' }}>
              {label}
            </div>
          ))}
        </div>
      </div>
      )}

      {isNew ? (
        <div style={{ flex: 1 }}>
          <MenuList
            {...{ taxonomy, vegOnly, selection, hasPhoto, goRef: goTo }}
            items={filteredItems}
            searching={Boolean(q)}
            onSelect={setSelection}
            cardProps={(item) => ({ ...cardProps(item), photo: hasPhoto(item) ? item.imageUrl : null, onBadPhoto: noteBadPhoto })}
          />
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '14px 18px 10px' }}>
            <div style={{ fontWeight: 600, fontSize: 20, color: 'var(--text, #1F1A17)' }}>{q ? 'Search results' : getGroups(taxonomy, selection.section).find((g) => g.key === selection.group)?.label}</div>
            <div style={{ fontSize: 13.5, color: 'var(--muted, #6B6259)' }}>{filteredItems.length} {filteredItems.length === 1 ? 'dish' : 'dishes'}</div>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '0 18px 90px', boxSizing: 'border-box' }}>
            {filteredItems.length === 0 ? (
              <div style={{ color: 'var(--muted, #6B6259)', fontSize: 13, padding: '24px 0' }}>{q ? 'No dish matches your search.' : 'Nothing here yet — try another category.'}</div>
            ) : (
              filteredItems.map((item) => <MenuItemCard key={item._id} {...cardProps(item)} />)
            )}
          </div>
        </>
      )}

      {tour && isNew && !outside && !user?.restaurant && !paused && !orderLoading && !hasActiveOrder && totalQuantity === 0 && (
        <HowItWorks lang={lang} onLang={switchLang} onClose={closeTour} />
      )}

      {picking && (
        <OptionPicker
          item={picking}
          lang={lang}
          onClose={() => setPicking(null)}
          onAdd={(d, choice, qty = 1) => {
            for (let n = 0; n < qty; n++) addItem(d, choice);
            setPicking(null);
          }}
        />
      )}

      {totalQuantity > 0 && (
        <CartSummaryBar totalQuantity={totalQuantity} subtotal={subtotal} onClick={() => navigate(cart)} onBrowse={isNew && !q ? () => setBrowsing(true) : undefined} />
      )}

      {isNew && !q && totalQuantity === 0 && (
        <BrowseButton onClick={() => setBrowsing(true)} style={{ position: 'fixed', left: 12, bottom: 14, zIndex: 40 }} />
      )}
      {browsing && (
        <Sheet title="Browse the menu" onClose={() => setBrowsing(false)}>
          {getSections(taxonomy).flatMap((sec) =>
            getGroups(taxonomy, sec.key).map((g) => {
              const inGroup = items.filter((i) => i.section === sec.key && i.group === g.key && (!vegOnly || i.isVeg === true));
              if (!inGroup.length) return null;
              return (
                <BrowseRow
                  key={`${sec.key}/${g.key}`}
                  photo={inGroup.find(hasPhoto)?.imageUrl}
                  name={g.label}
                  inside={g.hint || inGroup.slice(0, 3).map((i) => i.name).join(', ')}
                  count={inGroup.length}
                  onClick={() => {
                    setBrowsing(false);
                    goTo.current?.(sec.key, g.key);
                  }}
                />
              );
            })
          )}
        </Sheet>
      )}

      {/* Call waiter: rings on the staff screens. */}
      {!user?.restaurant && !isNew && !outside && <button
        onClick={() => setCalling(true)}
        aria-label="Call waiter"
        style={{ position: 'fixed', right: 16, bottom: totalQuantity > 0 ? 92 : 20, zIndex: 40, border: 0, borderRadius: 999, height: 48, display: 'flex', alignItems: 'center', gap: 8, padding: '0 18px', background: 'var(--text, #1F1A17)', color: '#fff', fontWeight: 500, fontSize: 15, boxShadow: '0 6px 18px rgba(0,0,0,0.2)', cursor: 'pointer', fontFamily: 'inherit' }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" /></svg>
        Call waiter
      </button>}
      {callMsg && !(isNew && calling) && (
        <div role="status" style={{ position: 'fixed', left: 16, right: 16, bottom: totalQuantity > 0 ? 150 : 78, zIndex: 40, padding: '12px 14px', borderRadius: 12, background: '#FFFFFF', border: '1px solid var(--border, #EDE6DC)', color: 'var(--text, #1F1A17)', fontSize: 14.5, fontWeight: 500, textAlign: 'center', boxShadow: '0 6px 18px rgba(0,0,0,0.12)' }}>
          {callMsg}
        </div>
      )}
      {calling && isNew && (
        <Sheet title={`Call waiter, Table ${table.tableNumber}`} onClose={() => { setCalling(false); setCallPicked(null); }}>
          <WaiterChoices onPick={callWaiter} picked={callPicked} />
          <p aria-live="polite" style={{ margin: 0, color: D.mut, minHeight: 21 }}>{callMsg}</p>
        </Sheet>
      )}
      {calling && !isNew && (
        <div onClick={() => setCalling(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(31,26,23,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 50 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, background: 'var(--bg, #FFFBF5)', borderRadius: '22px 22px 0 0', padding: '10px 18px 24px', boxSizing: 'border-box' }}>
            <div style={{ width: 40, height: 4, borderRadius: 4, background: 'var(--border-strong, #D6CCBF)', margin: '0 auto 8px' }} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ fontWeight: 600, fontSize: 19, color: 'var(--text, #1F1A17)' }}>Call waiter · Table {table.tableNumber}</div>
              <button onClick={() => setCalling(false)} aria-label="Close" style={{ width: 40, height: 40, border: 0, background: 'transparent', fontSize: 22, color: 'var(--muted, #57534E)', cursor: 'pointer' }}>✕</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {[
                ['water', 'Water', 'var(--blue, #2563EB)', 'var(--blue-bg, #DBEAFE)', 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z'],
                ['bill', 'Bill', 'var(--accent, #DC2626)', 'var(--accent-light, #FEE2E2)', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3'],
                ['help', 'Help', 'var(--amber, #D97706)', 'var(--amber-bg, #FEF3C7)', 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01'],
              ].map(([reason, label, fg, bg, d]) => (
                <button
                  key={reason}
                  onClick={() => callWaiter(reason)}
                  style={{ padding: '18px 8px 16px', borderRadius: 14, border: '1px solid var(--border, #EDE6DC)', background: '#fff', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}
                >
                  <span style={{ width: 52, height: 52, borderRadius: '50%', background: bg, display: 'grid', placeItems: 'center' }}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={fg} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
                  </span>
                  <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--text, #1F1A17)' }}>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
