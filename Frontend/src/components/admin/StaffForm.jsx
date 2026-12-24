import { STAFF_ROLES } from '../../utils/roles';
import { Drawer, Field, inputStyle } from './Classic';

export function StaffForm({ form, onChange, ...drawer }) {
  const set = (k) => (e) => onChange({ ...form, [k]: e.target.value });
  return (
    <Drawer title="Add staff member" width={400} saveLabel="Save staff" {...drawer}>
      <Field label="Name"><input value={form.name} onChange={set('name')} style={inputStyle} /></Field>
      <Field label="Email"><input type="email" value={form.email} onChange={set('email')} style={inputStyle} /></Field>
      <Field label="Role">
        <select value={form.role} onChange={set('role')} style={inputStyle}>
          {STAFF_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label} — {r.hint}</option>)}
        </select>
      </Field>
      <Field label="Password (8 letters or more)"><input type="password" value={form.password} onChange={set('password')} style={inputStyle} /></Field>
    </Drawer>
  );
}
