import { useEffect, useRef, useState } from 'react';
import { D, bare } from '../tmc/Customer';

// Small bubbles that point at the real buttons (data-tip) after a table QR is scanned.
// They never block the page: the guest can scroll and tap as usual.
const TEXT = {
  en: { add: 'Tap + to add a dish', cart: 'Tap here to order', waiter: 'Need help? Tap here', skip: 'Skip', ok: 'OK' },
  hi: { add: 'डिश जोड़ने के लिए + दबाएँ', cart: 'ऑर्डर करने के लिए यहाँ दबाएँ', waiter: 'मदद चाहिए? यहाँ दबाएँ', skip: 'छोड़ें', ok: 'ठीक है' },
};
const ALL = ['add', 'cart', 'waiter'];
const WIDE = 244;

// The first such button the guest can really see and tap: on the screen, with nothing over it.
function find(tip) {
  return [...document.querySelectorAll(`[data-tip="${tip}"]`)].find((el) => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  });
}

export function TapTips({ tableId, lang, hasItems }) {
  const key = `tips:${tableId}`; // sessionStorage: a new scan opens a new tab, so the tips show again
  const [seen, setSeen] = useState(() => (sessionStorage.getItem(key) || '').split(',').filter(Boolean));
  const [box, setBox] = useState(null);
  const target = useRef(null);
  const t = TEXT[lang] || TEXT.en;
  const left = ALL.filter((x) => !seen.includes(x) && !(x === 'add' && hasItems));
  const tip = left.find((x) => x !== 'cart' || hasItems); // the cart button is there only with a dish in it

  function done(list) {
    const next = [...new Set([...seen, ...list])];
    sessionStorage.setItem(key, next.join(','));
    setSeen(next);
  }

  // Stay on the button while the page scrolls or changes. Using the button counts as OK.
  useEffect(() => {
    if (!tip) return;
    let frame;
    let last = '';
    const follow = () => {
      const el = find(tip);
      target.current = el;
      const r = el?.getBoundingClientRect();
      const now = r ? [r.left, r.top, r.width, r.height].map(Math.round) : null;
      if (String(now) !== last) {
        last = String(now);
        setBox(now);
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    const used = (e) => target.current?.contains(e.target) && done([tip]);
    const esc = (e) => e.key === 'Escape' && done(ALL);
    document.addEventListener('click', used, true);
    document.addEventListener('keydown', esc);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('click', used, true);
      document.removeEventListener('keydown', esc);
      setBox(null);
    };
  }, [tip, seen]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!tip || !box) return null;
  const [x, y, w, h] = box;
  const above = y > window.innerHeight / 2;
  const middle = x + w / 2;
  const from = Math.min(Math.max(12, middle - WIDE / 2), document.documentElement.clientWidth - WIDE - 12);
  const small = { ...bare, minHeight: 44, padding: '0 14px', fontSize: 16, fontWeight: 600, color: '#FFFFFF' };

  return (
    <>
      <div aria-hidden="true" className="tmc-point" style={{ position: 'fixed', left: x - 5, top: y - 5, width: w + 10, height: h + 10, borderRadius: Math.min(h / 2 + 5, tip === 'cart' ? 20 : 99), border: `3px solid ${D.brass}`, boxSizing: 'border-box', pointerEvents: 'none', zIndex: 45 }} />
      <div role="status" style={{ position: 'fixed', left: from, width: WIDE, ...(above ? { bottom: window.innerHeight - y + 18 } : { top: y + h + 18 }), zIndex: 45, boxSizing: 'border-box', padding: '12px 6px 2px 14px', borderRadius: 14, background: D.ink, color: '#FFFFFF', boxShadow: '0 6px 20px rgba(27,26,23,.3)' }}>
        <span aria-hidden="true" style={{ position: 'absolute', left: middle - from - 7, [above ? 'bottom' : 'top']: -6, width: 14, height: 14, background: D.ink, transform: 'rotate(45deg)' }} />
        <div style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.35, paddingRight: 8 }}>{t[tip]}</div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          {left.length > 1 && <button type="button" onClick={() => done(ALL)} style={{ ...small, fontWeight: 500, opacity: 0.8 }}>{t.skip}</button>}
          <button type="button" onClick={() => done([tip])} style={{ ...small, color: 'var(--brass, #F2A625)' }}>{t.ok}</button>
        </div>
      </div>
    </>
  );
}
