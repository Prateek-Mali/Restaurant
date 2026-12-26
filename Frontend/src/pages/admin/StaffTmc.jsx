import { askBox } from '../../utils/askBox';
import { useRef } from 'react';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { D, bare } from '../../components/tmc/Customer';
import { useNarrow } from '../../hooks/useNarrow';
import { IconButton, Person, StaffButton, Switch } from '../../components/tmc/Staff';
import { AMBER, BLUE, ErrorLine, Field, GREEN, PageHead, Panel, Pill, RED, Table, col, page, picked, plainInput, small, stay, td } from '../../components/tmc/Admin';
import { formatCurrency } from '../../utils/formatCurrency';
import { roleLabel } from '../../utils/roles';

const ROLE = {
  chef: { icon: 'kitchen', color: AMBER, does: 'Cooks orders' },
  waiter: { icon: 'call-waiter', color: BLUE, does: 'Serves, books' },
  cashier: { icon: 'payments', color: GREEN, does: 'Takes payment' },
  admin: { icon: 'login', color: D.ink, does: 'Sees everything' },
};
const short = (role) => (role === 'cashier' ? 'Cashier' : roleLabel(role));

// Staff screen of the 2nd design. ManageStaff.jsx holds the data and the saving.
export function StaffTmc({ staff, loading, busy, selfId, form, setForm, onSave, saving, error, onToggle, onPin, onSalary, onRemove }) {
  const nameBox = useRef(null);
  const phone = useNarrow();
  const salaries = staff.filter((p) => p.active).reduce((s, p) => s + (p.salary || 0), 0);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  // The parts of one person: cells of the table, or a card on a phone.
  const roleOf = (p) => <Pill icon={(ROLE[p.role] || ROLE.admin).icon} color={(ROLE[p.role] || ROLE.admin).color}>{short(p.role)}</Pill>;
  const salaryOf = (p) => <StaffButton kind="second" icon="money" disabled={busy(p._id)} aria-label={`Salary of ${p.name}`} onClick={() => onSalary(p)}>{p.salary ? formatCurrency(p.salary) : 'Set salary'}</StaffButton>;
  const activeOf = (p) => (
    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <Switch on={p.active} label={`${p.name} active`} disabled={busy(p._id)} onClick={() => onToggle(p._id)} />
      <span style={{ fontWeight: 600, color: p.active ? GREEN : D.mut }}>{p.active ? 'Active' : 'Inactive'}</span>
    </span>
  );
  const pinOf = (p, word = '') => <StaffButton kind="second" icon="password" disabled={busy(p._id)} aria-label={`Payment PIN of ${p.name}`} onClick={() => onPin(p)}>{p.hasPin ? `Change ${word}` : 'Set PIN'}</StaffButton>;
  const removeOf = (p, style) => p._id !== selfId && <IconButton icon="delete" color={RED} label={`Remove ${p.name}`} disabled={busy(p._id)} style={style} onClick={async () => (await askBox({ title: `Remove ${p.name}?`, text: "They can't sign in any more.", ok: 'Remove' })) && onRemove(p._id)} />;

  return (
    <div style={page}>
      <PageHead title="Staff" sub={loading ? 'Loading staff…' : `${staff.length} people, ${staff.filter((p) => p.active).length} can sign in now${salaries ? `. Salaries ${formatCurrency(salaries)} a month` : ''}`}>
        <StaffButton icon="add" onClick={() => nameBox.current?.focus()}>Add staff member</StaffButton>
      </PageHead>

      {phone && staff.map((p) => (
        <Panel key={p._id} style={{ padding: 14, gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Person name={p.name} />
            <span style={{ ...col, flex: 1 }}><b style={{ fontWeight: 600 }}>{p.name}</b><span style={{ ...small, overflowWrap: 'anywhere' }}>{p.email}</span></span>
            {removeOf(p)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>{roleOf(p)}{activeOf(p)}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>{salaryOf(p)}{pinOf(p, 'PIN')}</div>
        </Panel>
      ))}
      {!phone && (
        <Table keep min={960} cols={[['Name', '19%'], ['Email', '20%'], ['Role', '13%'], ['Salary a month', '15%'], ['Active', '14%'], ['Payment PIN', '13%'], ['', '6%']]}>
          {staff.map((p) => (
            <tr key={p._id}>
              <td style={{ ...td, ...stay, background: '#FFFFFF' }}><span style={{ display: 'flex', alignItems: 'center', gap: 12, fontWeight: 600 }}><Person name={p.name} />{p.name}</span></td>
              <td style={{ ...td, color: D.mut }}>{p.email}</td>
              <td style={td}>{roleOf(p)}</td>
              <td style={td}>{salaryOf(p)}</td>
              <td style={td}>{activeOf(p)}</td>
              <td style={td}>{pinOf(p)}</td>
              <td style={td}>{removeOf(p, { marginLeft: 'auto' })}</td>
            </tr>
          ))}
        </Table>
      )}

      <Panel title="Add staff member" icon="person">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
          style={{ ...col, gap: 16 }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <Field label="Name" icon="person"><input ref={nameBox} required className="tmc-bare" value={form.name} onChange={set('name')} style={plainInput} /></Field>
            <Field label="Email" icon="email"><input required type="email" className="tmc-bare" value={form.email} onChange={set('email')} style={plainInput} /></Field>
            <Field label="Password (8 letters or more)" icon="password"><input required minLength={8} type="password" autoComplete="new-password" className="tmc-bare" value={form.password} onChange={set('password')} style={plainInput} /></Field>
            <Field label="Salary a month (optional)" icon="money"><input type="number" min="0" max="10000000" step="1" className="tmc-bare" value={form.salary} onChange={set('salary')} style={plainInput} /></Field>
          </div>
          <div style={{ ...col, gap: 8 }}>
            <span style={{ fontWeight: 600, fontSize: 16 }}>What will they do?</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
              {Object.entries(ROLE).map(([role, r]) => (
                <button key={role} type="button" aria-pressed={form.role === role} onClick={() => setForm({ ...form, role })} style={{ ...bare, display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', borderRadius: 14, padding: '12px 14px', boxShadow: `inset 0 0 0 1.5px ${D.line}`, ...(form.role === role ? picked : null) }}>
                  <TmcIcon name={r.icon} size={24} />
                  <span style={col}>
                    <span style={{ fontWeight: 700 }}>{short(role)}</span>
                    <span style={small}>{r.does}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
          <ErrorLine>{error}</ErrorLine>
          <StaffButton type="submit" icon="yes" disabled={saving} style={{ alignSelf: 'flex-start', minWidth: 160 }}>{saving ? 'Saving…' : 'Save'}</StaffButton>
        </form>
      </Panel>
    </div>
  );
}
