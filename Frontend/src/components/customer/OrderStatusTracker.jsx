import { useIsNew } from '../../hooks/useLook';
import { Progress } from '../tmc/Customer';

const STAGES = [
  ['Order placed', 'Sent straight to the kitchen'],
  ['Preparing', 'Chefs are cooking your dishes'],
  ['Ready', 'Fresh off the pass'],
  ['Served', 'Enjoy your meal'],
];

// Vertical stepper: done = green tick, current = red, coming = grey.
function OldOrderStatusTracker({ stageIndex, placedAt, accepted }) {
  return (
    <div style={{ padding: '18px 18px 4px', background: '#FFFFFF', border: '1px solid var(--border, #EDE6DC)', borderRadius: 16 }}>
      {STAGES.map((stage, i) => {
        const [label, sub] = accepted && i === 0 ? ['Order accepted', 'The kitchen will start soon'] : stage;
        const done = i < stageIndex || stageIndex === STAGES.length - 1;
        const now = i === stageIndex && !done;
        const color = done ? 'var(--green, #15803D)' : now ? 'var(--accent, #DC2626)' : 'var(--border-strong, #D6CCBF)';
        return (
          <div key={label} style={{ display: 'flex', gap: 14 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', flexShrink: 0, background: done || now ? color : '#FFFFFF', border: `2px solid ${color}`, boxSizing: 'border-box', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 14 }}>
                {done ? '✓' : now ? <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#fff', animation: 'livePulse 1.4s ease-in-out infinite' }} /> : ''}
              </div>
              {i < STAGES.length - 1 && <div style={{ width: 2, flex: 1, minHeight: 26, background: i < stageIndex ? 'var(--green, #15803D)' : 'var(--border, #EDE6DC)' }} />}
            </div>
            <div style={{ flex: 1, paddingBottom: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontWeight: 600, fontSize: 16.5, color: done || now ? 'var(--text, #1F1A17)' : 'var(--faint, #A8A29E)' }}>{label}</div>
                {i === 0 && placedAt && <div style={{ fontSize: 13.5, color: 'var(--muted, #6B6259)' }}>{placedAt}</div>}
              </div>
              <div style={{ fontSize: 14, color: done || now ? 'var(--muted, #57534E)' : 'var(--faint, #A8A29E)', marginTop: 2 }}>{sub}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function OrderStatusTracker(props) {
  return useIsNew() ? <Progress stage={props.stageIndex} accepted={props.accepted} /> : <OldOrderStatusTracker {...props} />;
}
