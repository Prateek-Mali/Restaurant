import { useEffect, useState } from 'react';
import authService from '../../services/authService';
import { useAuth } from '../../hooks/useAuth';
import { StaffForm } from '../../components/admin/StaffForm';
import { ClassicHead, RowActions } from '../../components/admin/Classic';
import { roleLabel } from '../../utils/roles';
import { useIsNew } from '../../hooks/useLook';
import { StaffTmc } from './StaffTmc';
import { Problem } from '../../components/Problem';
import { useAction } from '../../hooks/useAction';
import { say } from '../../utils/say';
import { apiMessage } from '../../utils/apiMessage';
import { askBox } from '../../utils/askBox';

const badge = { fontSize: 'var(--fs-11-5, 11.5px)', fontWeight: 600, padding: '3px 8px', borderRadius: 999, display: 'inline-block', width: 'fit-content' };
const EMPTY_FORM = { name: '', email: '', role: 'chef', password: '', salary: '' };

export function ManageStaff() {
  const isNew = useIsNew();
  const { user: currentUser } = useAuth();
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);

  const [failed, setFailed] = useState(false);
  const { run, busy, problem } = useAction();

  useEffect(() => {
    loadStaff();
  }, []);

  function loadStaff() {
    setLoading(true);
    setFailed(false);
    return authService
      .getAllStaff()
      .then(setStaff)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }

  function openAddForm() {
    setForm(EMPTY_FORM);
    setError('');
    setFormOpen(true);
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      const { linkSent } = await authService.registerStaff({ ...form, salary: Number(form.salary) || 0 });
      say(linkSent ? `${form.name} must open the link sent to ${form.email.trim()}, then can sign in` : `${form.name} added`);
      setFormOpen(false);
      setForm(EMPTY_FORM);
      await loadStaff();
    } catch (err) {
      setError(apiMessage(err, 'Could not add this person. Check the internet and try again.'));
    } finally {
      setSaving(false);
    }
  }

  const handleToggleActive = (id) =>
    run(async () => {
      const updated = await authService.toggleStaffActive(id);
      setStaff((prev) => prev.map((p) => (p._id === id ? { ...p, active: updated.active } : p)));
      say(updated.active ? 'Login turned on' : 'Login turned off');
    }, 'Could not change this login.', id);

  const handlePin = (p) =>
    run(async () => {
      const typed = await askBox({ title: `Payment PIN for ${p.name}`, text: `Asked every time ${p.name} confirms money. Without one, anyone holding their unlocked phone can mark a bill as paid.${p.hasPin ? ' Leave the PIN empty to remove it.' : ''}`, ok: 'Save', fields: [{ label: 'New PIN (4 to 6 digits)', digits: p.hasPin ? 'optional' : true }, { label: 'Your own password' }] });
      if (!typed) return;
      const hasPin = await authService.setStaffPin(p._id, ...typed);
      setStaff((prev) => prev.map((x) => (x._id === p._id ? { ...x, hasPin } : x)));
      say(hasPin ? `Payment PIN of ${p.name} saved` : `Payment PIN of ${p.name} removed`);
    }, 'Could not save the PIN.', p._id);

  const handleSalary = (p) =>
    run(async () => {
      const typed = await askBox({ title: `Salary of ${p.name}`, text: 'For one month. Reports takes it off your profit day by day. Only admins see it.', ok: 'Save', fields: [{ label: 'Salary for one month (₹)', input: { type: 'number', min: '0', max: '10000000', step: '1', inputMode: 'numeric', value: p.salary || '' } }] });
      if (!typed) return;
      const salary = await authService.setStaffSalary(p._id, Number(typed[0]) || 0);
      setStaff((prev) => prev.map((x) => (x._id === p._id ? { ...x, salary } : x)));
      say(`Salary of ${p.name} saved`);
    }, 'Could not save the salary.', p._id);

  const handleRemove = (id) =>
    run(async () => {
      await authService.deleteStaff(id);
      setStaff((prev) => prev.filter((p) => p._id !== id));
      setConfirmRemoveId(null);
    }, 'Could not remove this login.', id, 'Login removed');

  if (failed) return <Problem onRetry={loadStaff}>Could not load the staff list. Check the internet and try again.</Problem>;

  if (isNew)
    return (
      <>
        {problem}
        <StaffTmc staff={staff} loading={loading} busy={busy} selfId={currentUser?.id} form={form} setForm={setForm} onSave={handleSave} saving={saving} error={error} onToggle={handleToggleActive} onPin={handlePin} onSalary={handleSalary} onRemove={handleRemove} />
      </>
    );

  return (
    <div>
      {problem}
      <ClassicHead title="Staff" sub={`${staff.length} accounts · ${staff.filter((p) => p.active).length} active`} action="+ Add staff" onAction={openAddForm} />

      {loading ? (
        <div style={{ color: 'var(--muted, #6B7280)', fontSize: 'var(--fs-14, 14px)' }}>Loading staff…</div>
      ) : (
        <div className="admin-table" style={{ background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 16, overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1.8fr 0.8fr 0.9fr 1.2fr', padding: '12px 20px', background: 'var(--soft, #F3F4F6)', fontSize: 'var(--fs-12, 12px)', fontWeight: 600, color: 'var(--muted, #6B7280)', textTransform: 'uppercase', letterSpacing: 0.3 }}>
            <div>Name</div>
            <div>Email</div>
            <div>Role</div>
            <div>Status</div>
            <div>Actions</div>
          </div>

          {staff.map((p) => (
            <div key={p._id} style={{ display: 'grid', gridTemplateColumns: '1.6fr 1.8fr 0.8fr 0.9fr 1.2fr', padding: '14px 20px', borderTop: '1px solid var(--border, #E5E7EB)', alignItems: 'center' }}>
              <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 600, fontSize: 'var(--fs-14, 14px)', color: 'var(--text, #1F2937)' }}>{p.name}</div>
              <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)' }}>{p.email}</div>
              <div style={{ ...badge, ...(p.role === 'admin' ? { background: 'var(--accent-light, #FEECEC)', color: 'var(--accent-dark, #B91C1C)' } : { background: 'var(--blue-bg, #E9EEF6)', color: 'var(--blue, #3B6FA6)' }) }}>{roleLabel(p.role)}</div>
              <div style={{ ...badge, ...(p.active ? { background: 'var(--green-bg, #DCFCE7)', color: 'var(--green, #15803D)' } : { background: 'var(--soft, #F3F4F6)', color: 'var(--muted, #6B7280)' }) }}>{p.active ? 'Active' : 'Inactive'}</div>
              <RowActions
                action={p.active ? 'Deactivate' : 'Activate'}
                onAction={() => handleToggleActive(p._id)}
                second={p.hasPin ? 'Change PIN' : 'Set PIN'}
                onSecond={() => handlePin(p)}
                danger={p._id !== currentUser?.id && 'Remove'}
                confirming={confirmRemoveId === p._id}
                onAsk={() => setConfirmRemoveId(p._id)}
                onCancel={() => setConfirmRemoveId(null)}
                onDanger={() => handleRemove(p._id)}
              />
            </div>
          ))}
        </div>
      )}

      {formOpen && <StaffForm form={form} onChange={setForm} onCancel={() => setFormOpen(false)} onSave={handleSave} saving={saving} error={error} />}
    </div>
  );
}
