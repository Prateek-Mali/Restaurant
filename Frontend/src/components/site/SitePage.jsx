import { useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { OrdersLink } from './OrdersLink';
import '../../styles/site.css';

// Every page of the public website: the bar on top, the page, the footer. id = the restaurant's; without it there are no links.
export function SitePage({ id, name = '', children }) {
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => {
    if (!name) return undefined;
    const before = document.title;
    document.title = name;
    return () => { document.title = before; };
  }, [name]);

  return (
    <div className="site full">
      <header className="top"><div>
        <nav className="bar" aria-label="Main">
          {id && name ? <a className="mark home-link" title="Home" href={`/r/${id}`}>{name}</a> : <span className="mark">{name}</span>}
          {id && (
            <>
              <NavLink className="nav" end to={`/r/${id}`}>Home</NavLink>
              <NavLink className="nav" to={`/r/${id}/menu`}>Menu</NavLink>
              <NavLink className="nav" to={`/book/${id}`}>Visit</NavLink>
              <OrdersLink id={id} className="nav orders" />
              <Link className="btn" to={`/book/${id}`}>Book a table</Link>
            </>
          )}
        </nav>
      </div></header>
      <main>{children}</main>
      <footer><div className="wrap"><p>{name}</p><a href="/chef/login">Staff login</a></div></footer>
    </div>
  );
}

// One shower of marigold petals, after a booking.
export const Petals = ({ count }) => (
  <div className="petals" aria-hidden="true">
    {Array.from({ length: count }, (_, i) => (
      <i key={i} style={{ left: `${(i * 61.8) % 100}%`, width: 12 + (i % 4) * 4, height: 9 + (i % 4) * 3, background: ['#F6B52E', '#FF8A1F', '#FFD467', '#F2A9BE'][i % 4], animationDelay: `${(i % 9) * 0.09}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s` }} />
    ))}
  </div>
);
