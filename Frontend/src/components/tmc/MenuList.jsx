// The customer menu of the TMC 2nd design (Ink and Chilli): every dish in one scroll, under a
// sticky strip of photo categories that follows the scroll. Classic keeps its tabs.
import { useEffect, useRef } from 'react';
import { getSections, getGroups, getSubgroups } from '../../hooks/useMenuTaxonomy';
import { CategoryTabs } from '../customer/CategoryTabs';
import { D, DishCard, PhotoCategory } from './Customer';

const idOf = (section, group) => `menu-${section}-${group}`;
const grid = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '20px 14px' };
const h2 = { margin: 0, fontFamily: 'var(--font-head, inherit)', fontWeight: 700, letterSpacing: '-.01em', fontSize: 24, lineHeight: 1.15, color: D.ink };

// Photo cards first, then the dishes without a photo as rows. An odd number of photos starts
// with a full-width one, so the two columns always end level.
function Dishes({ items, hasPhoto, cardProps }) {
  const photos = items.filter(hasPhoto).sort((a, b) => (a.popular || 99) - (b.popular || 99));
  return (
    <div style={grid}>
      {[...photos, ...items.filter((i) => !hasPhoto(i))].map((item, i) => (
        <DishCard key={item._id} lead={i === 0 && photos.length % 2 === 1} {...cardProps(item)} />
      ))}
    </div>
  );
}

const Head = ({ title, count }) => (
  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingBottom: 12 }}>
    <h2 style={h2}>{title}</h2>
    {count != null && <span style={{ color: D.mut, whiteSpace: 'nowrap' }}>{count} {count === 1 ? 'dish' : 'dishes'}</span>}
  </div>
);

export function MenuList({ taxonomy, items, searching, vegOnly, selection, onSelect, hasPhoto, onBadPhoto, cardProps, goRef }) {
  const bar = useRef(null);
  const tapped = useRef(false); // a tapped tab stays lit until the customer scrolls by hand

  // Only the parts of the menu that have a dish to show.
  const inGroup = (s, g) => items.filter((i) => i.section === s && i.group === g);
  const shown = Object.fromEntries(
    Object.entries(taxonomy)
      .map(([key, s]) => [key, { ...s, groups: Object.fromEntries(Object.entries(s.groups).filter(([g]) => inGroup(key, g).length)) }])
      .filter(([, s]) => Object.keys(s.groups).length)
  );
  const groups = getSections(shown).flatMap((s) => getGroups(shown, s.key).map((g) => ({ ...g, section: s.key })));

  function go(section, group) {
    const el = document.getElementById(idOf(section, group));
    if (!el) return;
    tapped.current = true;
    onSelect({ section, group, subgroup: null });
    const by = el.getBoundingClientRect().top - (bar.current?.offsetHeight || 0);
    // Near: glide. Far: go straight there, as photos loading on the way would move the target.
    const glide = Math.abs(by) < window.innerHeight * 2 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollBy({ top: by, behavior: glide ? 'smooth' : 'auto' });
  }
  if (goRef) goRef.current = go;

  const ids = groups.map((g) => idOf(g.section, g.key)).join();
  useEffect(() => {
    if (searching) return undefined;
    const follow = () => {
      if (tapped.current) return;
      const line = (bar.current?.getBoundingClientRect().bottom || 0) + 60;
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const now = atEnd ? groups[groups.length - 1] : groups.filter((g) => document.getElementById(idOf(g.section, g.key))?.getBoundingClientRect().top <= line).pop() || groups[0];
      if (now) onSelect((old) => (old.section === now.section && old.group === now.key ? old : { section: now.section, group: now.key, subgroup: null }));
    };
    const byHand = () => { tapped.current = false; };
    const hand = ['wheel', 'touchmove', 'keydown', 'pointerdown'];
    follow();
    window.addEventListener('scroll', follow, { passive: true });
    hand.forEach((e) => window.addEventListener(e, byHand, { passive: true }));
    return () => {
      window.removeEventListener('scroll', follow);
      hand.forEach((e) => window.removeEventListener(e, byHand));
    };
  }, [ids, searching]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!items.length) {
    return (
      <div style={{ padding: '60px 20px 120px', textAlign: 'center', color: D.mut }}>
        <strong style={{ display: 'block', fontSize: 22, color: D.ink }}>{searching ? 'No dish matches' : 'No dishes here yet'}</strong>
        {searching ? `Try a shorter word${vegOnly ? ', or turn off Veg' : ''}.` : vegOnly ? 'Turn off Veg to see the full menu.' : 'Please ask a waiter.'}
      </div>
    );
  }
  if (searching) {
    return (
      <div style={{ padding: '18px 18px 100px' }}>
        <Head title="Search results" count={items.length} />
        <Dishes {...{ items, hasPhoto, cardProps }} />
      </div>
    );
  }

  // Only dishes with a photo, and one of each name.
  const popular = items.filter((i) => i.popular && hasPhoto(i)).sort((a, b) => a.popular - b.popular).filter((i, n, all) => all.findIndex((x) => x.name === i.name) === n);
  return (
    <>
      {popular.length >= 3 && (
        <section style={{ paddingTop: 14 }}>
          <div style={{ padding: '0 18px' }}><Head title="Popular here" /></div>
          <div style={{ display: 'flex', gap: 14, overflowX: 'auto', scrollbarWidth: 'none', padding: '0 18px 16px', scrollSnapType: 'x proximity', scrollPadding: '0 18px' }}>
            {popular.map((item) => (
              <div key={item._id} style={{ width: 158, flexShrink: 0, scrollSnapAlign: 'start' }}><DishCard tile {...cardProps(item)} /></div>
            ))}
          </div>
        </section>
      )}

      <div ref={bar} style={{ position: 'sticky', top: 0, zIndex: 20, background: '#FFFFFF', borderBottom: `1px solid ${D.line}` }}>
        <div style={{ display: 'flex', gap: 2, padding: '4px 10px 0', overflowX: 'auto', scrollbarWidth: 'none', borderBottom: `1px solid ${D.line}` }}>
          {getSections(shown).map((s) => {
            const withPhoto = getGroups(shown, s.key).flatMap((g) => inGroup(s.key, g.key)).filter(hasPhoto);
            const face = withPhoto.find((i) => i.popular) || withPhoto[0];
            return <PhotoCategory key={s.key} label={s.label} photo={face?.imageUrl} onBadPhoto={() => onBadPhoto(face._id)} on={s.key === selection.section} onClick={() => go(s.key, getGroups(shown, s.key)[0].key)} />;
          })}
        </div>
        <CategoryTabs hideSections hideSubgroups taxonomy={shown} section={selection.section} group={selection.group} onChange={(to) => go(to.section, to.group)} />
      </div>

      <div style={{ padding: '0 18px 100px' }}>
        {groups.map((g) => {
          const dishes = inGroup(g.section, g.key);
          const cuisines = getSubgroups(shown, g.section, g.key).map((c) => ({ ...c, dishes: dishes.filter((d) => d.subgroup === c.key) })).filter((c) => c.dishes.length);
          return (
            <section key={idOf(g.section, g.key)} id={idOf(g.section, g.key)} style={{ paddingTop: 22 }}>
              <Head title={g.label} count={dishes.length} />
              {cuisines.length ? (
                cuisines.map((c, i) => (
                  <div key={c.key} style={{ paddingTop: i ? 24 : 0 }}>
                    <h3 style={{ margin: '0 0 10px', fontSize: 17, fontWeight: 600, color: D.mut }}>{c.label}</h3>
                    <Dishes items={c.dishes} {...{ hasPhoto, cardProps }} />
                  </div>
                ))
              ) : (
                <Dishes items={dishes} {...{ hasPhoto, cardProps }} />
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

// Grey shapes of the menu while it loads (the free server can take a while to wake up).
export function MenuLoading() {
  const block = (style) => <div className="tmc-load" style={{ background: 'var(--soft, #F5F3EE)', borderRadius: 14, ...style }} />;
  return (
    <div role="status" style={{ minHeight: '100vh', background: '#FFFFFF', padding: 18, boxSizing: 'border-box', fontFamily: 'var(--font, Inter), system-ui, sans-serif', color: D.mut }}>
      {block({ height: 30, width: 150, marginBottom: 20 })}
      {block({ height: 46, marginBottom: 22 })}
      <p style={{ margin: '0 0 14px' }}>Getting the menu ready…</p>
      {block({ height: 176, marginBottom: 20 })}
      <div style={grid}>{[0, 1, 2, 3].map((n) => <div key={n}>{block({ height: 132, marginBottom: 9 })}{block({ height: 18, width: '70%' })}</div>)}</div>
    </div>
  );
}
