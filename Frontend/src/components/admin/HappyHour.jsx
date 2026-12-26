import { useEffect, useState } from 'react';
import menuService from '../../services/menuService';
import { Problem } from '../Problem';
import { useAction } from '../../hooks/useAction';
import { getGroups, getSections, useMenuTaxonomy } from '../../hooks/useMenuTaxonomy';
import { clock, isOn } from '../../utils/happyHour';
import { Btn, C, Field, Modal } from '../../pages/super/ui';

const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
const label = { fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: C.body, marginBottom: 6 };
const tick = { display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, color: C.ink, cursor: 'pointer' };
const toggle = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

// Admin: lower prices at set times. Saving with the switch off keeps the times for later.
export function HappyHour({ onClose }) {
  const { taxonomy, loading, reload } = useMenuTaxonomy();
  const [form, setForm] = useState(null);
  const [failed, setFailed] = useState(false);
  const { run, busy, problem } = useAction();

  function load() {
    setFailed(false);
    menuService.getHappyHour().then(({ on, percent, from, to, days, groups } = {}) => setForm((typed) => typed || (percent ? { on: !!on, percent, from, to, days, groups, whole: !groups.length } : { on: true, percent: 20, from: '16:00', to: '19:00', days: DAYS.map(([d]) => d), groups: [], whole: true }))).catch(() => setFailed(true));
  }
  useEffect(load, []);
  const put = (patch) => setForm({ ...form, ...patch });

  const all = taxonomy ? getSections(taxonomy).flatMap((s) => getGroups(taxonomy, s.key).map((g) => ({ key: `${s.key}/${g.key}`, label: g.label, section: s.label }))) : [];
  const groups = form && !form.whole ? form.groups.filter((k) => all.some((g) => g.key === k)) : []; // a deleted category drops out
  const missing = form && (!form.days.length ? 'Pick at least one day.' : !form.from || !form.to || form.from === form.to ? 'Pick a start time and a different end time.' : !form.whole && !groups.length ? 'Pick at least one category.' : '');

  async function save(e) {
    e.preventDefault();
    const { on, percent, from, to, days } = form;
    if (await run(() => menuService.saveHappyHour({ on, percent: Number(percent), from, to, days, groups }), 'Could not save happy hour.', '', 'Happy hour saved')) onClose();
  }

  return (
    <Modal title="Happy hour" onClose={busy() ? undefined : onClose} width={520}>
      {problem}
      {(failed || (!taxonomy && !loading)) && <Problem onRetry={() => { load(); reload(); }}>Could not load happy hour. Check the internet and try again.</Problem>}
      {form && taxonomy ? (
        <form onSubmit={save}>
          <label style={{ ...tick, fontWeight: 700, marginBottom: 8 }}>
            <input type="checkbox" checked={form.on} onChange={(e) => put({ on: e.target.checked })} style={{ width: 22, height: 22 }} />
            Happy hour is {form.on ? 'on' : 'off'}
          </label>
          <Field label="Discount %" type="number" inputMode="numeric" min="1" max="90" step="1" required value={form.percent} onChange={(e) => put({ percent: e.target.value })} />
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}><Field label="Starts at" type="time" required value={form.from} onChange={(e) => put({ from: e.target.value })} /></div>
            <div style={{ flex: 1, minWidth: 0 }}><Field label="Ends at" type="time" required value={form.to} onChange={(e) => put({ to: e.target.value })} /></div>
          </div>
          <div style={label}>Days</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
            {DAYS.map(([d, name]) => <Btn key={d} kind={form.days.includes(d) ? 'dark' : 'ghost'} aria-pressed={form.days.includes(d)} onClick={() => put({ days: toggle(form.days, d) })} style={{ minHeight: 44, padding: '0 12px' }}>{name}</Btn>)}
          </div>
          <div style={label}>Which dishes</div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            {[[true, 'Whole menu'], [false, 'Some categories']].map(([v, name]) => <Btn key={name} kind={form.whole === v ? 'dark' : 'ghost'} aria-pressed={form.whole === v} onClick={() => put({ whole: v })} style={{ minHeight: 44, flex: 1 }}>{name}</Btn>)}
          </div>
          {!form.whole && (
            <div style={{ maxHeight: 220, overflowY: 'auto', border: `1px solid ${C.line}`, borderRadius: 10, padding: '4px 12px' }}>
              {all.map((g) => (
                <label key={g.key} style={tick}>
                  <input type="checkbox" checked={groups.includes(g.key)} onChange={() => put({ groups: toggle(groups, g.key) })} style={{ width: 20, height: 20, flexShrink: 0 }} />
                  <span>{g.label} <span style={{ color: C.muted }}>{g.section}</span></span>
                </label>
              ))}
            </div>
          )}
          <div style={{ color: C.muted, fontSize: 'var(--fs-13, 13px)', margin: '12px 0' }}>
            {missing || `₹100 becomes ₹${100 - (Number(form.percent) || 0)}, ${clock(form.from)} to ${clock(form.to)}${form.to < form.from ? ' (after midnight)' : ''}. ${form.on ? (isOn(form) ? 'It is on right now.' : 'Prices change by themselves at these times.') : 'Turn it on to use it.'} Combos and add-ons keep their own price.`}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn onClick={onClose} disabled={busy()} style={{ minHeight: 48 }}>Cancel</Btn>
            <Btn kind="dark" type="submit" disabled={busy() || !!missing} style={{ minHeight: 48, flex: 1 }}>{busy() ? 'Saving…' : 'Save'}</Btn>
          </div>
        </form>
      ) : !failed && <div style={{ color: C.muted }}>Loading…</div>}
    </Modal>
  );
}
