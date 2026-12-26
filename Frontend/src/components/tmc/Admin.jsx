// Page parts of the TMC 2nd design's restaurant admin screens (Ink and Chilli looks; Classic keeps the old pages).
import { useState } from 'react';
import { TmcIcon } from './TmcIcon';
import { D, bare } from './Customer';

export const GREEN = '#1E6B41';
export const RED = '#A3341F';
export const AMBER = 'var(--brass-dark, #8A5300)';
export const BLUE = '#2B5788';
export const PURPLE = '#5F4A86';

export const page = { display: 'flex', flexDirection: 'column', gap: 18, fontSize: 17, lineHeight: 1.45, color: D.ink, minWidth: 0 };
export const col = { display: 'flex', flexDirection: 'column', minWidth: 0 };
export const line = { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' };
export const small = { fontSize: 16, color: D.mut };
export const field = { width: '100%', height: 48, boxSizing: 'border-box', padding: '0 12px', fontSize: 17, fontFamily: 'inherit', color: D.ink, background: '#FFFFFF', minWidth: 0 };
export const picked = { background: 'var(--accent-light, #EFECE5)', boxShadow: `inset 0 0 0 2px ${D.a}` };

// Page title, a line under it, and the page's buttons on the right.
export function PageHead({ title, sub, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
      <div style={col}>
        <h1 style={{ margin: 0, fontFamily: 'var(--font-head, inherit)', fontWeight: 700, letterSpacing: '-.01em', fontSize: 30, lineHeight: 1.15 }}>{title}</h1>
        <span style={{ color: D.mut }}>{sub}</span>
      </div>
      <div style={line}>{children}</div>
    </div>
  );
}

// White card, with an optional heading row (icon, title, things on the right).
export function Panel({ title, icon, right, style, children, ...rest }) {
  return (
    <section {...rest} style={{ background: '#FFFFFF', border: `1px solid ${D.line}`, borderRadius: 18, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0, padding: 20, ...style }}>
      {title && (
        <div style={line}>
          {icon && <TmcIcon name={icon} size={24} />}
          <h2 style={{ margin: 0, fontFamily: 'var(--font-head, inherit)', fontWeight: 700, letterSpacing: '-.01em', fontSize: 22, lineHeight: 1.2 }}>{title}</h2>
          {right && <div style={{ ...line, gap: 8, marginLeft: 'auto' }}>{right}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

// A part that stays closed until it is tapped. plain: without its own card, for inside one.
export function Fold({ title, icon, start = false, plain, children }) {
  const [open, setOpen] = useState(start);
  return (
    <details open={open} onToggle={(e) => e.target === e.currentTarget && setOpen(e.currentTarget.open)} style={{ minWidth: 0, ...(plain ? { borderTop: `1px solid ${D.line}` } : { background: '#FFFFFF', border: `1px solid ${D.line}`, borderRadius: 18, padding: '4px 20px' }) }}>
      <summary style={{ ...line, cursor: 'pointer', listStyle: 'none', minHeight: 52, fontWeight: 700, fontSize: plain ? 17 : 20, flexWrap: 'nowrap' }}>
        {icon && <TmcIcon name={icon} size={22} />}
        <span style={{ flex: 1, minWidth: 0 }}>{title}</span>
        <TmcIcon name={open ? 'less' : 'add'} size={20} />
      </summary>
      <div style={{ ...col, gap: 14, padding: plain ? '4px 0 10px' : '6px 0 16px' }}>{children}</div>
    </details>
  );
}

// "More": the rarer actions of a row, in words. The device draws the list, so a sliding table never cuts it off.
// options: [[label, action, disabled]]
export function More({ label, disabled, options }) {
  return (
    <select aria-label={label} disabled={disabled} value="" onChange={(e) => options[e.target.value][1]()} style={{ ...field, width: 96, height: 44, fontWeight: 600, borderRadius: 12, cursor: 'pointer' }}>
      <option value="" disabled hidden>More</option>
      {options.map(([text, , off], i) => <option key={text} value={i} disabled={off}>{text}</option>)}
    </select>
  );
}

// Table inside a card; slides sideways on a phone. cols: [[heading, width]]
// keep: the first column stays in view while the rest slides, 'both' = the last one (the buttons) too.
export function Table({ cols, min = 760, children, keep, bare: noCard }) {
  const table = (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', minWidth: min, borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
        <thead>
          <tr>
            {cols.map(([h, w], i) => (
              <th key={i} style={{ width: w, textAlign: 'left', fontSize: 16, fontWeight: 600, color: D.mut, background: D.soft, padding: '11px 12px', ...(keep && i === 0 ? stay : keep === 'both' && i === cols.length - 1 ? stayEnd : null), borderRadius: i === 0 ? '12px 0 0 12px' : i === cols.length - 1 ? '0 12px 12px 0' : 0 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
  return noCard ? table : <Panel style={{ padding: 8 }}>{table}</Panel>;
}
export const stay = { position: 'sticky', left: 0, zIndex: 1 };
export const stayEnd = { position: 'sticky', right: 0, zIndex: 1 };
export const td = { padding: '9px 12px', borderBottom: `1px solid ${D.line}`, fontSize: 17, verticalAlign: 'middle', overflow: 'hidden', textOverflow: 'ellipsis' };

// Label above a box; with an icon the box draws the line and the input inside stays plain (class tmc-bare).
export function Field({ label, icon, children, style }) {
  return (
    <label style={{ ...col, gap: 6, fontWeight: 600, fontSize: 16, ...style }}>
      {label}
      {icon ? <IconInput icon={icon}>{children}</IconInput> : children}
    </label>
  );
}
export function IconInput({ icon, children, style }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 48, boxSizing: 'border-box', border: '1.5px solid var(--border-strong, #C9C4B8)', borderRadius: 12, padding: '0 12px', background: '#FFFFFF', color: D.mut, fontWeight: 400, minWidth: 0, ...style }}>
      <TmcIcon name={icon} size={20} />
      {children}
    </span>
  );
}
export const plainInput = { ...bare, cursor: 'text', flex: 1, width: '100%', minWidth: 0, height: 44, fontSize: 17, color: D.ink };

// Pill: icon and word on soft.
export function Pill({ icon, color = D.ink, background = D.soft, children }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', fontWeight: 600, fontSize: 16, padding: '5px 11px', borderRadius: 99, color, background }}>
      {icon && <TmcIcon name={icon} size={16} stroke={2.2} />}
      {children}
    </span>
  );
}
export function IconBox({ icon, color = D.ink, size = 44, background = D.soft }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, width: size, height: size, borderRadius: 12, color, background }}>
      <TmcIcon name={icon} size={22} />
    </span>
  );
}

// Row of choices, one picked. options: [[value, label, icon]]
export function Segments({ options, value, onChange, pad = 14 }) {
  return (
    <div style={{ display: 'flex', gap: 4, background: D.soft, borderRadius: 14, flexWrap: 'wrap', padding: 4 }}>
      {options.map(([v, label, icon]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} style={{ ...bare, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontWeight: 600, borderRadius: 10, whiteSpace: 'nowrap', flex: '1 0 auto', minHeight: 44, padding: `0 ${pad}px`, color: D.ink, ...(v === value ? { background: D.a, color: '#FFFFFF' } : null) }}>
          {icon && <TmcIcon name={icon} size={19} />}
          {label}
        </button>
      ))}
    </div>
  );
}

export function ErrorLine({ children }) {
  return children ? (
    <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, color: RED, fontWeight: 600 }}>
      <TmcIcon name="problem" size={20} />
      {children}
    </div>
  ) : null;
}
export const Empty = ({ children }) => <div style={{ color: D.mut, padding: '6px 0' }}>{children}</div>;
