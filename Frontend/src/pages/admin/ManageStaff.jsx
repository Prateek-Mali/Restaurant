import { useEffect, useState } from 'react';
import authService from '../../services/authService';
import { useAuth } from '../../hooks/useAuth';
import { StaffForm } from '../../components/admin/StaffForm';
import { roleLabel } from '../../utils/roles';
import { useIsNew } from '../../hooks/useLook';
import { StaffTmc } from './StaffTmc';

const EMPTY_FORM = { name: '', email: '', role: 'chef', password: '' };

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

  useEffect(() => {
    loadStaff();
  }, []);

  function loadStaff() {
    setLoading(true);
    return authService
      .getAllStaff()
      .then(setStaff)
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
      await authService.registerStaff(form);
      setFormOpen(false);
      setForm(EMPTY_FORM);
      await loadStaff();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create staff member');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(id) {
    const updated = await authService.toggleStaffActive(id);
    setStaff((prev) => prev.map((p) => (p._id === id ? { ...p, active: updated.active } : p)));
  }

  async function handleRemove(id) {
    await authService.deleteStaff(id);
    setStaff((prev) => prev.filter((p) => p._id !== id));
    setConfirmRemoveId(null);
  }

  if (isNew)
    return <StaffTmc staff={staff} loading={loading} selfId={currentUser?.id} form={form} setForm={setForm} onSave={handleSave} saving={saving} error={error} onToggle={handleToggleActive} onRemove={handleRemove} />;

  const activeCount = staff.filter((p) => p.active).length;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <div style={{ fontFamily: 'var(--font-head, Inter), system-ui, sans-serif', fontWeight: 'var(--head-weight, 800)', fontSize: 32, letterSpacing: '-0.02em', color: 'var(--text, #1F2937)' }}>Staff</div>
          <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)', marginTop: 4 }}>
            {staff.length} accounts · {activeCount} active
          </div>
        </div>
        <div
          onClick={openAddForm}
          style={{ padding: '11px 18px', background: 'var(--accent, #DC2626)', color: '#fff', borderRadius: 12, fontWeight: 600, fontSize: 'var(--fs-13-5, 13.5px)', cursor: 'pointer' }}
        >
          + Add staff
        </div>
      </div>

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

          {staff.map((p) => {
            const isSelf = p._id === currentUser?.id;
            const confirming = confirmRemoveId === p._id;
            return (
              <div
                key={p._id}
                style={{ display: 'grid', gridTemplateColumns: '1.6fr 1.8fr 0.8fr 0.9fr 1.2fr', padding: '14px 20px', borderTop: '1px solid var(--border, #E5E7EB)', alignItems: 'center' }}
              >
                <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 600, fontSize: 'var(--fs-14, 14px)', color: 'var(--text, #1F2937)' }}>{p.name}</div>
                <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)' }}>{p.email}</div>
                <div
                  style={{
                    fontSize: 'var(--fs-11-5, 11.5px)',
                    fontWeight: 600,
                    padding: '3px 8px',
                    borderRadius: 999,
                    display: 'inline-block',
                    width: 'fit-content',
                    background: p.role === 'admin' ? 'var(--accent-light, #FEECEC)' : 'var(--blue-bg, #E9EEF6)',
                    color: p.role === 'admin' ? 'var(--accent-dark, #B91C1C)' : 'var(--blue, #3B6FA6)',
                  }}
                >
                  {roleLabel(p.role)}
                </div>
                <div
                  style={{
                    fontSize: 'var(--fs-11-5, 11.5px)',
                    fontWeight: 600,
                    padding: '3px 8px',
                    borderRadius: 999,
                    display: 'inline-block',
                    width: 'fit-content',
                    background: p.active ? 'var(--green-bg, #DCFCE7)' : 'var(--soft, #F3F4F6)',
                    color: p.active ? 'var(--green, #15803D)' : 'var(--muted, #6B7280)',
                  }}
                >
                  {p.active ? 'Active' : 'Inactive'}
                </div>

                {confirming ? (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div
                      onClick={() => handleRemove(p._id)}
                      style={{ fontSize: 'var(--fs-12, 12px)', fontWeight: 700, color: '#fff', background: 'var(--accent, #DC2626)', padding: '5px 9px', borderRadius: 7, cursor: 'pointer' }}
                    >
                      Remove
                    </div>
                    <div onClick={() => setConfirmRemoveId(null)} style={{ fontSize: 'var(--fs-12, 12px)', fontWeight: 600, color: 'var(--muted, #6B7280)', cursor: 'pointer' }}>
                      Cancel
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 14 }}>
                    <div onClick={() => handleToggleActive(p._id)} style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: 'var(--text, #1F2937)', cursor: 'pointer', textDecoration: 'underline' }}>
                      {p.active ? 'Deactivate' : 'Activate'}
                    </div>
                    {!isSelf && (
                      <div onClick={() => setConfirmRemoveId(p._id)} style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: 'var(--faint, #9CA3AF)', cursor: 'pointer', textDecoration: 'underline' }}>
                        Remove
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {formOpen && (
        <StaffForm
          form={form}
          onChange={setForm}
          onCancel={() => setFormOpen(false)}
          onSave={handleSave}
          saving={saving}
          error={error}
        />
      )}
    </div>
  );
}
