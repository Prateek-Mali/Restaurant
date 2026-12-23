import '../../styles/site.css';

// Every page of the public website: the bar on top, the page, the footer.
export function SitePage({ name, children }) {
  return (
    <div className="site full">
      {name && <header className="top"><div><div className="bar"><span className="mark">{name}</span></div></div></header>}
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
