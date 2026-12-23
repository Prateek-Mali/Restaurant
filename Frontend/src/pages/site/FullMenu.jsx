import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DishCard } from '../../components/site/DishCard';
import { SitePage } from '../../components/site/SitePage';
import { Wait } from '../../components/site/Wait';
import { useSite } from '../../hooks/useSite';

// The restaurant's whole menu (/r/<restaurant id>/menu), only to look at. Ordering starts from the table's QR.
export function FullMenu() {
  const { restaurantId: id } = useParams();
  const { data, problem, load } = useSite(id);
  const [section, setSection] = useState('');
  const [veg, setVeg] = useState(false);
  if (!data) return <Wait problem={problem} onRetry={load} />;

  const { info, dishes } = data;
  const sections = data.sections.filter((s) => dishes.some((d) => d.section === s.key));
  const list = sections.flatMap((s) => dishes.filter((d) => d.section === s.key && (!section || section === s.key) && (!veg || d.isVeg === true)));
  const pill = (key, label) => <button key={key} type="button" className="pill" aria-pressed={section === key} onClick={() => setSection(key)}>{label}</button>;
  const note = [info.gst && 'Prices include 5% GST.', info.qr && 'At the restaurant, scan the QR code on your table to order.'].filter(Boolean).join(' ');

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
          {list.length > 0 ? (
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
    </SitePage>
  );
}
