import { Link, useParams } from 'react-router-dom';
import { DishCard } from '../../components/site/DishCard';
import { OrdersLink } from '../../components/site/OrdersLink';
import { SitePage } from '../../components/site/SitePage';
import { Wait } from '../../components/site/Wait';
import { useSite } from '../../hooks/useSite';
import { hoursText } from '../../utils/bookingTime';

// Five dishes to show first: the most ordered, then others, those with a photo first.
const firstFive = (dishes) => [...dishes].sort((a, b) => !a.imageUrl - !b.imageUrl || (a.popular || 99) - (b.popular || 99)).slice(0, 5);

// The restaurant's home page (/r/<restaurant id>). Words about food show only when the menu has that food.
export function Home() {
  const { restaurantId: id } = useParams();
  const { data, problem, load } = useSite(id);
  if (!data) return <Wait problem={problem} onRetry={load} />;

  const { info, dishes } = data;
  const has = (...words) => words.every((w) => dishes.some((d) => d.name.toLowerCase().includes(w)));
  const tandoor = has('tandoori', 'biryani');
  const hours = hoursText(info);
  const visit = [hours, info.address && `at ${info.address}`].filter(Boolean).join(', ');

  return (
    <SitePage id={id} name={info.name}>
      <section className="hero dark">
        <img src="/site/tableTop.jpg" alt="Bowls of curry on a dark table" />
        <div className="wrap">
          <h1>{tandoor ? 'Hot tandoor.' : 'Good food.'}<br />Full table.</h1>
          <p>{tandoor ? `Tandoor, biryani and curries at ${info.name}.` : `Eat with us at ${info.name}.`}</p>
          <div className="acts">{info.collect && <Link className="btn" to={`/r/${id}/menu`}>Order and collect</Link>}<Link className={info.collect ? 'btn pale' : 'btn'} to={`/book/${id}`}>Book a table</Link><OrdersLink id={id} className="btn pale" />{!info.collect && <Link className="btn pale" to={`/r/${id}/menu`}>See the menu</Link>}</div>
        </div>
      </section>

      {dishes.length > 0 && (
        <section className="band">
          <div className="wrap">
            <div className="head"><h2>Start with these</h2><Link className="btn line" to={`/r/${id}/menu`}>{info.collect ? 'Full menu, order here' : 'See the full menu'}</Link></div>
            <ul className="cards row" tabIndex={0} aria-label="Dishes, scroll sideways">{firstFive(dishes).map((d) => <DishCard key={d._id} d={d} />)}</ul>
          </div>
        </section>
      )}

      {has('tandoori chicken', 'paneer tikka', 'naan') && (
        <section className="split tandoor dark">
          <img src="/site/grill.jpg" loading="lazy" alt="Tandoori chicken on a rack with lime and onion" />
          <div>
            <h2>Straight from the tandoor</h2>
            <p>Tandoori chicken on the bone, paneer charred on the skewer, and naan that reaches you hot.</p>
            <Link className="btn" to={`/r/${id}/menu`}>See the menu</Link>
          </div>
        </section>
      )}

      <section className="split flip cloth">
        <img src="/site/serving.jpg" loading="lazy" alt="A thali being served at a table set with copper cups" />
        <div>
          <h2>Bring everyone</h2>
          <p>{visit ? `${visit[0].toUpperCase()}${visit.slice(1)}.` : 'Book a table for your family or friends.'}</p>
          <Link className="btn" to={`/book/${id}`}>Book a table</Link>
        </div>
      </section>
    </SitePage>
  );
}
