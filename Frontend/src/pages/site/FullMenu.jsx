import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams, useSearchParams } from 'react-router-dom';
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
import { formatCurrency } from '../../utils/formatCurrency';

// The restaurant's whole menu (/r/<restaurant id>/menu). With "Order and collect" on (info.collect) dishes can be ordered here,
// ?step=order is the form. Otherwise it is only to look at, and ordering starts from the table's QR.
// Its own cart: a table's cart must not end up here.
export const FullMenu = () => <CartProvider><Menu /></CartProvider>;

function Menu() {
  const { restaurantId: id } = useParams();
  const { data, problem, load } = useSite(id);
  const [section, setSection] = useState('');
  const [veg, setVeg] = useState(false);
  const [pick, setPick] = useState(null); // the dish whose size or add-ons are being chosen
  const [params, setParams] = useSearchParams();
  const cart = useCart();
  const happy = useHappyMenu(data?.dishes);
  if (!data) return <Wait problem={problem} onRetry={load} />;

  const { info } = data;
  const dishes = info.collect ? happy : data.dishes;
  const sections = data.sections.filter((s) => dishes.some((d) => d.section === s.key));
  const list = sections.flatMap((s) => dishes.filter((d) => d.section === s.key && (!section || section === s.key) && (!veg || d.isVeg === true)));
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

  const order = (d) => {
    if (!info.collect) return undefined;
    const mine = cart.lineList.filter((l) => l.menuItem._id === d._id);
    const plain = !d.variants.length && !d.addons.length;
    return {
      n: mine.reduce((sum, l) => sum + l.quantity, 0),
      onMore: () => (plain ? cart.addItem(d) : setPick(d)),
      onLess: () => cart.decItem(mine.at(-1).key),
    };
  };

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
          {info.collect && dishes.length > 0 && <p className="lead collect">Order here, pay by UPI, and collect it at the time you choose.</p>}
          <p className="collect"><OrdersLink id={id} className="pill" /></p>
          {list.length > 0 ? (
            <ul className="cards grid2" key={section + veg}>
              {list.map((d) => <DishCard key={d._id} d={d} order={order(d)} />)}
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
