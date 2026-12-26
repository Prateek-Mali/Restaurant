import { useEffect, useState } from 'react';
import { D, bare } from '../tmc/Customer';

// Small bubbles that point at the real buttons (data-tip) and lead a guest who scanned a table QR
// through one whole order: menu, cart, order status, bill. They never block the page.
const TEXT = {
  en: {
    type: 'Pick a type of food here',
    add: 'Tap + on the dish you want',
    size: 'Choose here, then tap Add below',
    cart: 'Tap here to see your order',
    qty: 'Want more or less? Change it here',
    place: 'All good? Tap here to order. A waiter confirms it, then the kitchen starts',
    track: 'See here when your food is ready',
    more: 'Still hungry? Add more food here',
    waiter: 'Need help? Call a waiter here',
    bill: 'Finished eating? Tap here for the bill',
    pay: 'Tap here to pay by UPI, or pay the waiter',
    skip: 'Skip', ok: 'OK',
  },
  hi: {
    type: 'यहाँ से खाने का प्रकार चुनें',
    add: 'जो डिश चाहिए उस पर + दबाएँ',
    size: 'यहाँ चुनें, फिर नीचे Add दबाएँ',
    cart: 'अपना ऑर्डर देखने के लिए यहाँ दबाएँ',
    qty: 'कम या ज़्यादा चाहिए? यहाँ बदलें',
    place: 'सब ठीक है? ऑर्डर के लिए यहाँ दबाएँ। वेटर पक्का करेगा, फिर खाना बनेगा',
    track: 'खाना कब तैयार है, यहाँ देखें',
    more: 'और कुछ चाहिए? यहाँ से जोड़ें',
    waiter: 'मदद चाहिए? यहाँ से वेटर बुलाएँ',
    bill: 'खाना हो गया? बिल के लिए यहाँ दबाएँ',
    pay: 'UPI से पेमेंट के लिए यहाँ दबाएँ, या वेटर को दें',
    skip: 'छोड़ें', ok: 'ठीक है',
  },
};
const WIDE = 252;

const all = (tip) => [...document.querySelectorAll(`[data-tip="${tip}"]`)];
// The first such button the guest can really see and tap: on the screen, with nothing over it.
const find = (tip) =>
  all(tip).find((el) => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  });

// tips: what this screen can show now, in order. start: the menu begins the tips; the other screens
// only go on with them, so a phone that joins a table later is left alone.
export function TapTips({ tableId, tips, start, lang = localStorage.getItem('menuLang') }) {
  const key = `tips:${tableId}`; // sessionStorage: a new scan opens a new tab, so the tips show again
  const [seen, setSeen] = useState(() => (sessionStorage.getItem(key) ?? (start ? '' : 'skip')).split(','));
  const [box, setBox] = useState(null);
  const t = TEXT[lang] || TEXT.en;
  const tip = seen.includes('skip') ? undefined : tips.find((x) => !seen.includes(x));

  function done(list) {
    const next = [...new Set([...seen, ...list])];
    sessionStorage.setItem(key, next.join(','));
    setSeen(next);
  }

  // Stay on the button while the page scrolls or changes. Using a button counts as OK for it and
  // for the tips before it.
  useEffect(() => {
    if (!tip) return;
    const only = all(tip);
    if (only.length === 1 && !find(tip)) only[0].scrollIntoView({ block: 'center' });
    let frame;
    let last = '';
    const follow = () => {
      const el = find(tip);
      const r = el?.getBoundingClientRect();
      const now = r ? [r.left, r.top, r.width, r.height, parseInt(getComputedStyle(el).borderRadius, 10) || 12].map(Math.round) : null;
      if (String(now) !== last) {
        last = String(now);
        setBox(now);
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    const used = (e) => {
      const at = tips.indexOf(e.target.closest?.('[data-tip]')?.dataset.tip);
      if (at >= 0) done(tips.slice(0, at + 1));
    };
    const esc = (e) => e.key === 'Escape' && done(['skip']);
    document.addEventListener('click', used, true);
    document.addEventListener('keydown', esc);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('click', used, true);
      document.removeEventListener('keydown', esc);
      setBox(null);
    };
  }, [tip, seen, tips.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!tip || !box) return null;
  const [x, y, w, h, corner] = box;
  const above = y > window.innerHeight / 2;
  const middle = x + w / 2;
  const from = Math.min(Math.max(12, middle - WIDE / 2), document.documentElement.clientWidth - WIDE - 12);
  const small = { ...bare, minHeight: 44, padding: '0 14px', fontSize: 16, fontWeight: 600, color: '#FFFFFF' };

  return (
    <>
      <div aria-hidden="true" className="tmc-point no-print" style={{ position: 'fixed', left: x - 5, top: y - 5, width: w + 10, height: h + 10, borderRadius: corner + 5, border: `3px solid ${D.brass}`, boxSizing: 'border-box', pointerEvents: 'none', zIndex: 60 }} />
      <div role="status" className="no-print" style={{ position: 'fixed', left: from, width: WIDE, ...(above ? { bottom: window.innerHeight - y + 18 } : { top: y + h + 18 }), zIndex: 60, boxSizing: 'border-box', padding: '12px 6px 2px 14px', borderRadius: 14, background: D.ink, color: '#FFFFFF', outline: '1px solid rgba(255,255,255,.45)', boxShadow: '0 6px 20px rgba(27,26,23,.3)' }}>
        <span aria-hidden="true" style={{ position: 'absolute', left: middle - from - 7, [above ? 'bottom' : 'top']: -6, width: 14, height: 14, background: D.ink, transform: 'rotate(45deg)' }} />
        <div style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.35, paddingRight: 8 }}>{t[tip]}</div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" onClick={() => done(['skip'])} style={{ ...small, fontWeight: 500, opacity: 0.8 }}>{t.skip}</button>
          <button type="button" onClick={() => done([tip])} style={{ ...small, color: 'var(--brass, #F2A625)' }}>{t.ok}</button>
        </div>
      </div>
    </>
  );
}
