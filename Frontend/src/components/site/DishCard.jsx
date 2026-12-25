import { formatCurrency } from '../../utils/formatCurrency';

// Green dot = veg, brown triangle = non-veg. A dish nobody marked shows nothing.
function Veg({ veg }) {
  const c = veg ? '#1E7F3C' : '#9C2B1B';
  return (
    <svg width="24" height="24" viewBox="0 0 40 40" role="img" aria-label={veg ? 'Veg' : 'Non-veg'}>
      <rect x="3" y="3" width="34" height="34" rx="4" fill="#fff" stroke={c} strokeWidth="5" />
      {veg ? <circle cx="20" cy="20" r="9" fill={c} /> : <path d="M20 10 30 28H10Z" fill={c} />}
    </svg>
  );
}

// Wikimedia photos come in any size: ask for one that fits the card, not the original.
const sized = (url) => (url.includes('Special:FilePath') && !url.includes('?') ? `${url}?width=500` : url);

// Less, how many, more.
export const Steps = ({ name, n, onLess, onMore }) => (
  <div className="steps">
    <button type="button" aria-label={`One less ${name}`} onClick={onLess}>−</button>
    <span aria-live="polite">{n}</span>
    <button type="button" aria-label={`One more ${name}`} onClick={onMore}>+</button>
  </div>
);

// order: { n, onLess, onMore } when the dish can be ordered here.
// No photo (or a broken one): the cloth pattern behind it shows.
export const DishCard = ({ d, order }) => (
  <li>
    <div className="shot cloth">
      {d.imageUrl && <img src={sized(d.imageUrl)} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
      {d.isVeg !== null && <Veg veg={d.isVeg} />}
    </div>
    <div className="name">{d.name}<b>{d.from && <small>from </small>}{formatCurrency(d.price)}</b></div>
    {d.description && <p>{d.description}</p>}
    {order && (order.n ? <Steps name={d.name} {...order} /> : <button type="button" className="pill add" aria-label={`Add ${d.name}`} onClick={order.onMore}>Add</button>)}
  </li>
);
