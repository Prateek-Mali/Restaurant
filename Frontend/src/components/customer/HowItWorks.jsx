import { useEffect, useRef, useState } from 'react';
import { D, bare, MainButton, Sheet } from '../tmc/Customer';
import { TmcIcon } from '../tmc/TmcIcon';

const STEPS = {
  en: [
    ['menu', 'Choose your food', 'Tap + on a dish to add it to your cart.'],
    ['cart', 'Place your order', 'Open the cart and tap Place order. A waiter confirms it, then the kitchen starts.'],
    ['time', 'Watch it live', 'This phone shows when your food is being cooked and when it is ready.'],
    ['bill', 'Pay when you finish', 'Open View bill to pay by UPI, or pay the waiter. Need help? Tap Waiter at the top.'],
  ],
  hi: [
    ['menu', 'खाना चुनें', 'डिश पर + दबाएँ, वह कार्ट में जुड़ जाएगी।'],
    ['cart', 'ऑर्डर करें', 'कार्ट खोलें और Place order दबाएँ। वेटर पक्का करेगा, फिर रसोई में खाना बनेगा।'],
    ['time', 'लाइव देखें', 'खाना कब बन रहा है और कब तैयार है, इसी फ़ोन पर दिखेगा।'],
    ['bill', 'खाने के बाद पेमेंट', 'View bill खोलकर UPI से पेमेंट करें, या वेटर को दें। मदद चाहिए? ऊपर Waiter दबाएँ।'],
  ],
};
const WORDS = { en: ['Skip', 'Back', 'Next', 'See the menu'], hi: ['छोड़ें', 'पीछे', 'आगे', 'मेन्यू देखें'] };

// Four short steps shown after a table QR is scanned. Skip, Escape or a tap outside closes it.
export function HowItWorks({ lang, onLang, onClose }) {
  const [at, setAt] = useState(0);
  const box = useRef(null);
  useEffect(() => box.current?.focus(), []);
  const steps = STEPS[lang] || STEPS.en;
  const [skip, back, next, done] = WORDS[lang] || WORDS.en;
  const [icon, title, text] = steps[at];
  const last = at === steps.length - 1;
  const small = { ...bare, minHeight: 44, padding: '0 14px', borderRadius: 12, fontWeight: 600, fontSize: 16, color: D.ink };

  return (
    <Sheet onClose={onClose}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="how-title" onKeyDown={(e) => e.key === 'Escape' && onClose()} style={{ outline: 'none', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button type="button" aria-label="Change language" onClick={() => onLang(lang === 'hi' ? 'en' : 'hi')} style={{ ...small, background: D.soft }}>{lang === 'hi' ? 'English' : 'हिंदी'}</button>
          <button type="button" onClick={onClose} style={{ ...small, background: D.soft }}>{skip}</button>
        </div>
        <div aria-live="polite" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 8, minHeight: 236 }}>
          <span style={{ width: 96, height: 96, borderRadius: 48, background: 'var(--brass-light, #F9E7C3)', display: 'grid', placeItems: 'center', marginBottom: 6 }}>
            <TmcIcon name={icon} size={46} stroke={1.5} />
          </span>
          <div style={{ color: D.mut, fontSize: 15 }}>{at + 1} / {steps.length}</div>
          <h2 id="how-title" style={{ margin: 0, fontWeight: 700, letterSpacing: '-.01em', fontSize: 26, lineHeight: 1.2 }}>{title}</h2>
          <p style={{ margin: 0, color: D.mut, fontSize: 17, lineHeight: 1.45, maxWidth: 340 }}>{text}</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {at > 0 && <button type="button" onClick={() => setAt(at - 1)} style={{ ...small, minHeight: 58, padding: '0 20px', borderRadius: 16, background: D.soft, flexShrink: 0 }}>{back}</button>}
          <MainButton onClick={() => (last ? onClose() : setAt(at + 1))}>{last ? done : next}</MainButton>
        </div>
      </div>
    </Sheet>
  );
}
