import { clock } from '../../utils/happyHour';

export function HappyBanner({ items }) {
  const now = items.filter((i) => i.happyNow);
  if (!now.length) return null;
  const { percent, to } = now[0].happy;
  return (
    <div role="status" style={{ margin: '8px 18px 0', padding: '11px 14px', borderRadius: 12, background: 'var(--green-bg, #DCFCE7)', color: 'var(--green, #166534)', fontSize: 15, fontWeight: 600 }}>
      Happy hour: {percent}% off {now.length < items.length ? 'some dishes ' : ''}till {clock(to)}
    </div>
  );
}
