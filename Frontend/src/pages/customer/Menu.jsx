import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import menuService from '../../services/menuService';
import tableService from '../../services/tableService';
import { useCart } from '../../hooks/useCart';
import { useAuth } from '../../hooks/useAuth';
import { useActiveOrder } from '../../hooks/useActiveOrder';
import { useMenuTaxonomy, getSections, getGroups } from '../../hooks/useMenuTaxonomy';
import { CustomerHeader } from '../../components/layout/CustomerHeader';
import { CategoryTabs } from '../../components/customer/CategoryTabs';
import { MenuItemCard } from '../../components/customer/MenuItemCard';
import { CartSummaryBar } from '../../components/customer/CartSummaryBar';
import { ActiveOrderBanner } from '../../components/customer/ActiveOrderBanner';
import { OptionPicker } from '../../components/customer/OptionPicker';
import { lineKey } from '../../context/CartContext';

export function Menu() {
  const { tableId } = useParams();
  const navigate = useNavigate();
  const { lineList, totalQuantity, subtotal, addItem, incItem, decItem, clearCart } = useCart();
  const { hasActiveOrder, latestStatus, total } = useActiveOrder(tableId);
  const { taxonomy, loading: taxonomyLoading } = useMenuTaxonomy();
  const { user } = useAuth();

  const [table, setTable] = useState(null);
  const [items, setItems] = useState([]);
  const [selection, setSelection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [picking, setPicking] = useState(null); // dish whose size/add-on sheet is open
  const [vegOnly, setVegOnly] = useState(false);
  const [calling, setCalling] = useState(false); // "Call waiter" sheet open
  const [callMsg, setCallMsg] = useState('');
  const [lang, setLang] = useState(() => localStorage.getItem('menuLang') || 'en');
  function switchLang(next) {
    setLang(next);
    localStorage.setItem('menuLang', next);
  }

  // The cart is shared by the whole app: empty it when moving to another table, so a
  // waiter's items for one table never show up on the next.
  useEffect(() => {
    if (sessionStorage.getItem('cartTable') !== tableId) {
      clearCart();
      sessionStorage.setItem('cartTable', tableId);
    }
  }, [tableId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    Promise.all([tableService.resolveTable(tableId), menuService.getMenu(tableId)])
      .then(([tableData, menuItems]) => {
        setTable(tableData);
        setItems(menuItems);
      })
      .catch((err) =>
        setError(
          err.response?.data?.code === 'RESTAURANT_UNAVAILABLE'
            ? 'Online ordering is not available at this restaurant right now. Please ask staff to take your order.'
            : 'This table QR code is not valid. Please ask staff for help.'
        )
      )
      .finally(() => setLoading(false));
  }, [tableId]);

  // Land on the first section/group once the taxonomy arrives, rather than hardcoding
  // a starting point that could stop existing if the menu structure changes.
  useEffect(() => {
    if (!taxonomy || selection) return;
    const firstSection = getSections(taxonomy)[0]?.key;
    const firstGroup = getGroups(taxonomy, firstSection)[0]?.key;
    setSelection({ section: firstSection, group: firstGroup, subgroup: null });
  }, [taxonomy, selection]);

  if (loading || taxonomyLoading || !selection) {
    return <div style={{ minHeight: '100vh', background: '#FAF6F0', padding: 24, fontFamily: "'Public Sans', system-ui, sans-serif", color: '#8C8073' }}>Loading menu…</div>;
  }

  if (error) {
    return (
      <div style={{ minHeight: '100vh', background: '#FAF6F0', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: "'Public Sans', system-ui, sans-serif" }}>
        <div style={{ textAlign: 'center', color: '#2B2420', fontSize: 14 }}>{error}</div>
      </div>
    );
  }

  // Paused by the admin or a waiter: customers can look but not order. Staff still can.
  const paused = table.qrOrdering === false && !['admin', 'waiter', 'cashier'].includes(user?.role);
  const q = search.trim().toLowerCase();
  const filteredItems = items.filter(
    (i) =>
      (!vegOnly || i.isVeg === true) &&
      // Searching looks across the whole menu, not just the open category.
      (q
        ? `${i.name} ${i.description || ''} ${i.nameHi || ''} ${i.descriptionHi || ''}`.toLowerCase().includes(q)
        : i.section === selection.section &&
          i.group === selection.group &&
          // No subgroup picked means "All" within this group.
          (!selection.subgroup || i.subgroup === selection.subgroup))
  );

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#FAF6F0', fontFamily: "'Public Sans', system-ui, sans-serif" }}>
      <CustomerHeader tableNumber={table.tableNumber} restaurantName={table.restaurantName} />
      {hasActiveOrder && <ActiveOrderBanner tableId={tableId} status={latestStatus} total={total} />}

      {paused && (
        <div style={{ margin: '8px 20px 0', padding: '12px 14px', borderRadius: 12, background: '#FCE3D6', color: '#C24A26', fontSize: 13, fontWeight: 600 }}>
          Ordering from the phone is turned off right now. You can still see the menu, but you can't order. Please ask a waiter to take your order.
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, padding: '10px 20px 4px', alignItems: 'center' }}>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search dishes…"
          style={{ flex: 1, minWidth: 0, padding: '10px 14px', borderRadius: 999, border: '1px solid #E7DCCC', background: '#fff', fontSize: 14, color: '#2B2420', fontFamily: 'inherit' }}
        />
        <div
          onClick={() => setVegOnly(!vegOnly)}
          style={{ flexShrink: 0, padding: '9px 12px', borderRadius: 999, border: `1px solid ${vegOnly ? '#1E8E3E' : '#E7DCCC'}`, background: vegOnly ? '#E8F5EC' : '#fff', color: vegOnly ? '#1E8E3E' : '#8C8073', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
        >
          🟢 Veg only
        </div>
        <div style={{ flexShrink: 0, display: 'flex', borderRadius: 999, border: '1px solid #E7DCCC', background: '#fff', overflow: 'hidden', fontSize: 12.5, fontWeight: 700 }}>
          {[['en', 'EN'], ['hi', 'हिं']].map(([key, label]) => (
            <div key={key} onClick={() => switchLang(key)} style={{ padding: '9px 10px', cursor: 'pointer', background: lang === key ? '#2B2420' : 'transparent', color: lang === key ? '#fff' : '#8C8073' }}>
              {label}
            </div>
          ))}
        </div>
      </div>

      {!q && <CategoryTabs
        taxonomy={taxonomy}
        section={selection.section}
        group={selection.group}
        subgroup={selection.subgroup}
        onChange={setSelection}
      />}

      <div style={{ flex: 1, overflowY: 'auto', padding: '4px 20px 24px', boxSizing: 'border-box' }}>
        {filteredItems.length === 0 ? (
          <div style={{ color: '#8C8073', fontSize: 13, padding: '24px 0' }}>{q ? 'No dish matches your search.' : 'Nothing here yet — try another category.'}</div>
        ) : (
          filteredItems.map((item) => (
            <MenuItemCard
              key={item._id}
              item={item}
              quantity={lineList.filter((l) => l.menuItem._id === item._id).reduce((n, l) => n + l.quantity, 0)}
              onAdd={paused ? undefined : (d) => (d.variants?.length || d.addons?.length ? setPicking(d) : addItem(d))}
              lang={lang}
              onInc={() => incItem(lineKey(item))}
              onDec={() => decItem(lineKey(item))}
            />
          ))
        )}
      </div>

      {picking && (
        <OptionPicker
          item={picking}
          lang={lang}
          onClose={() => setPicking(null)}
          onAdd={(d, choice) => {
            addItem(d, choice);
            setPicking(null);
          }}
        />
      )}

      {totalQuantity > 0 && (
        <CartSummaryBar totalQuantity={totalQuantity} subtotal={subtotal} onClick={() => navigate(`/menu/${tableId}/cart`)} />
      )}

      {/* Call waiter: rings on the staff screens. */}
      <button
        onClick={() => setCalling(true)}
        aria-label="Call waiter"
        style={{ position: 'fixed', right: 16, bottom: totalQuantity > 0 ? 92 : 20, zIndex: 40, border: 0, borderRadius: 999, padding: '12px 16px', background: '#2B2420', color: '#fff', fontWeight: 800, fontSize: 13.5, boxShadow: '0 6px 18px rgba(0,0,0,0.2)', cursor: 'pointer', fontFamily: 'inherit' }}
      >
        🔔 Call waiter
      </button>
      {callMsg && (
        <div role="status" style={{ position: 'fixed', left: 16, right: 16, bottom: totalQuantity > 0 ? 150 : 78, zIndex: 40, padding: '12px 14px', borderRadius: 12, background: '#FDFBF8', border: '1px solid #E7DCCC', color: '#2B2420', fontSize: 13.5, fontWeight: 600, textAlign: 'center', boxShadow: '0 6px 18px rgba(0,0,0,0.12)' }}>
          {callMsg}
        </div>
      )}
      {calling && (
        <div onClick={() => setCalling(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(43,36,32,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 50 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, background: '#FAF6F0', borderRadius: '20px 20px 0 0', padding: '20px 20px 24px', boxSizing: 'border-box' }}>
            <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 17, color: '#2B2420', marginBottom: 12 }}>Call a waiter for…</div>
            {[['water', '💧 Water'], ['bill', '🧾 The bill'], ['help', '🙋 Something else']].map(([reason, label]) => (
              <div
                key={reason}
                onClick={async () => {
                  setCalling(false);
                  try {
                    await tableService.callWaiter(tableId, reason);
                    setCallMsg('Waiter called 👍 Someone is coming.');
                  } catch (err) {
                    setCallMsg(err.response?.data?.message || 'Could not call the waiter. Please wave to the staff.');
                  }
                  setTimeout(() => setCallMsg(''), 5000);
                }}
                style={{ padding: '14px 16px', borderRadius: 12, border: '1.5px solid #E7DCCC', background: '#fff', fontSize: 15, fontWeight: 600, color: '#2B2420', marginBottom: 8, cursor: 'pointer' }}
              >
                {label}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
