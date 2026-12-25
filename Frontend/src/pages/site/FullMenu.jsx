import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { DishNote } from '../../components/customer/DishNote';
import { OptionPicker } from '../../components/customer/OptionPicker';
import { CollectForm } from '../../components/site/CollectForm';
import { DishCard } from '../../components/site/DishCard';
import { OrdersLink } from '../../components/site/OrdersLink';
import { SitePage } from '../../components/site/SitePage';
import { Wait } from '../../components/site/Wait';
import { CartProvider } from '../../context/CartContext';
import { useCart } from '../../hooks/useCart';
import { useHappyMenu } from '../../hooks/useHappyMenu';
import { useSite } from '../../hooks/useSite';
import { BillLine, DishGrid } from '../chef/QuickBillTmc';
import { formatCurrency } from '../../utils/formatCurrency';

// The restaurant's whole menu (/r/<restaurant id>/menu). With "Order and collect" on (info.collect) dishes can be ordered here,
// ?step=order is the form. Otherwise it is only to look at, and ordering starts from the table's QR.
// Its own cart: a table's cart must not end up here. It works like the waiter's order pad (pages/chef/OrderPad.jsx).
export function FullMenu() {
  const { restaurantId: id } = useParams();
  return <CartProvider key={id} saveAs={`siteCart:${id}`}><Menu /></CartProvider>;
}

function Menu() {
  const { restaurantId: id } = useParams();
  const { data, problem, load } = useSite(id);
  const [section, setSection] = useState('');
  const [veg, setVeg] = useState(false);
  const [search, setSearch] = useState('');
  const [pick, setPick] = useState(null); // the dish whose size or add-ons are being chosen
  const [params, setParams] = useSearchParams();
  const cart = useCart();
  const happy = useHappyMenu(data?.dishes);
  useEffect(() => { if (happy) cart.reprice(happy); }, [happy]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return <Wait problem={problem} onRetry={load} />;

  const { info } = data;
  const dishes = info.collect ? happy : data.dishes;
  const sections = data.sections.filter((s) => dishes.some((d) => d.section === s.key));
  const list = sections.flatMap((s) => dishes.filter((d) => d.section === s.key && (!section || section === s.key) && (!veg || d.isVeg === true) && d.name.toLowerCase().includes(search.trim().toLowerCase())));
  const pill = (key, label) => <button key={key} type="button" className="pill" aria-pressed={section === key} onClick={() => setSection(key)}>{label}</button>;
  const note = [info.gst && 'Prices include 5% GST.', info.qr && 'At the restaurant, scan the QR code on your table to order.'].filter(Boolean).join(' ');

  const go = (step) => { setParams(step ? { step } : {}); window.scrollTo(0, 0); };
  if (info.collect && params.get('step') === 'order' && cart.lineList.length > 0)
    return (
      <SitePage id={id} name={info.name}>
        <section className="page band"><div className="wrap">
          <h1>Order and collect</h1>
          <CollectForm restaurantId={id} info={info} cart={cart} onBack={() => go('')} onStale={() => { load(); cart.clearCart(); }} />
        </div></section>
      </SitePage>
    );

  const inBill = {};
  cart.lineList.forEach((l) => { inBill[l.menuItem._id] = (inBill[l.menuItem._id] || 0) + l.quantity; });
  const add = (d) => (d.variants.length || d.addons.length ? setPick(d) : cart.addItem(d));

  return (
    <SitePage id={id} name={info.name}>
      <section className="page band">
        <div className="wrap">
          <div className="head">
            <h1>Our menu</h1>
            {dishes.length > 0 && (
              <div className="menu-tools">
                {sections.length > 1 && [pill('', 'All'), ...sections.map((s) => pill(s.key, s.label))]}
                {dishes.some((d) => d.isVeg === true) && <button type="button" className="pill veg" aria-pressed={veg} onClick={() => setVeg(!veg)}>Veg only</button>}
              </div>
            )}
          </div>
          {info.collect && dishes.length > 0 && <p className="lead collect">Tap dishes to add them, pay by UPI, and collect at the time you choose.</p>}
          <p className="collect"><OrdersLink id={id} className="pill" /></p>
          {info.collect && dishes.length > 0 ? (
            <div className="pad">
              <div>
                <input type="search" className="tmc-own" aria-label="Search dish" placeholder="Search dish" value={search} onChange={(e) => setSearch(e.target.value)} />
                <DishGrid dishes={list} inBill={inBill} onDish={add} about />
              </div>
              <aside className="sheet" aria-label="Your order">
                <h3>Your order</h3>
                {!cart.lineList.length && <p>Tap dishes to add them.</p>}
                {cart.lineList.map((l) => (
                  <div key={l.key}>
                    <BillLine name={l.label} url={l.menuItem.imageUrl} price={l.price} quantity={l.quantity} onLess={() => cart.decItem(l.key)} onMore={() => cart.incItem(l.key)} />
                    <DishNote dish={l.label} value={l.note} onChange={(text) => cart.setNote(l.key, text)} />
                  </div>
                ))}
                <p className="total"><span>Total</span><b>{formatCurrency(cart.subtotal)}</b></p>
                <button type="button" className="btn" disabled={!cart.lineList.length} onClick={() => go('order')}>Place order</button>
              </aside>
            </div>
          ) : list.length > 0 ? (
            <ul className="cards grid2" key={section + veg}>
              {list.map((d) => <DishCard key={d._id} d={d} />)}
              <li className="ask">
                <h2>Found your dish?</h2>
                <p>Book a table and have it fresh.</p>
                <Link className="btn" to={`/book/${id}`}>Book a table</Link>
              </li>
            </ul>
          ) : (
            <p className="lead">{dishes.length ? 'No dish is marked veg here. Try another group.' : 'The menu is not ready yet. Please call the restaurant.'}</p>
          )}
          {note && <p className="note">{note}</p>}
        </div>
      </section>
      {info.collect && cart.totalQuantity > 0 && (
        <div className="cartbar" role="status">
          <span>{cart.totalQuantity} {cart.totalQuantity === 1 ? 'dish' : 'dishes'}, <b>{formatCurrency(cart.subtotal)}</b></span>
          <button type="button" className="btn" onClick={() => go('order')}>Place order</button>
        </div>
      )}
      {pick && createPortal(
        <OptionPicker item={pick} onClose={() => setPick(null)} onAdd={(d, choice, qty = 1) => { for (let i = 0; i < qty; i++) cart.addItem(d, choice); setPick(null); }} />,
        document.body
      )}
    </SitePage>
  );
}
