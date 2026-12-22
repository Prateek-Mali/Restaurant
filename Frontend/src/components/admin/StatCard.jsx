import { useIsNew } from '../../hooks/useLook';
import { NumberCard } from '../tmc/Staff';

// tone: 'good' (green), 'bad' (red) or 'muted' for the small line under the number.
const TONE = { good: 'var(--green, #15803D)', bad: 'var(--accent, #DC2626)', muted: 'var(--muted, #6B7280)' };

function OldStatCard({ label, value, delta, tone = 'good' }) {
  return (
    <div style={{ background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 14, padding: '18px 20px', boxShadow: '0 1px 2px rgba(0,0,0,0.04)' }}>
      <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #4B5563)', fontWeight: 500 }}>{label}</div>
      <div style={{ fontWeight: 600, fontSize: 30, letterSpacing: '-0.02em', color: 'var(--text, #1F2937)', marginTop: 6 }}>{value}</div>
      {delta && <div style={{ fontSize: 'var(--fs-13, 13px)', color: TONE[tone], fontWeight: 500, marginTop: 6 }}>{delta}</div>}
    </div>
  );
}

export function StatCard(props) {
  return useIsNew() ? <NumberCard {...props} /> : <OldStatCard {...props} />;
}
