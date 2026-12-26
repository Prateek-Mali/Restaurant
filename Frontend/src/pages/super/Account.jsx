import { useState } from 'react';
import authService from '../../services/authService';
import { useAuth } from '../../hooks/useAuth';
import { Btn, C, Card, ErrorText, Field, PageTitle } from './ui';
import { apiMessage } from '../../utils/apiMessage';

// The super admin, or a restaurant's admin, changes their own login email and password.
export function Account() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ email: user?.email || '', newPassword: '', confirm: '', currentPassword: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    setDone('');
    if (form.newPassword !== form.confirm) return setError('The two new passwords do not match');

    setSaving(true);
    try {
      const updated = await authService.updateMe({
        email: form.email,
        newPassword: form.newPassword,
        currentPassword: form.currentPassword,
      });
      const { link, ...me } = updated;
      setUser(me);
      setForm({ email: updated.email, newPassword: '', confirm: '', currentPassword: '' });
      if (link && !link.sent) return setError(link.reason ? `The email was not changed. ${link.reason}` : 'The email was not changed. Please try again.');
      setDone(link ? `Saved. Now open the link we sent to ${link.to}. Until then sign in with ${updated.email}.` : 'Saved.');
    } catch (err) {
      setError(apiMessage(err, 'Could not save'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ maxWidth: 480 }}>
      <PageTitle title="My account" subtitle="Change the email and password you sign in with" />
      <Card>
        <form onSubmit={submit}>
          <Field label="Login email" type="email" value={form.email} onChange={set('email')} required />
          <Field label="New password" type="password" value={form.newPassword} onChange={set('newPassword')} minLength={8} hint="At least 8 characters. Leave empty to keep your current password. A new one signs out your other devices." autoComplete="new-password" />
          <Field label="Type new password again" type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
          <div style={{ borderTop: `1px solid ${C.line}`, margin: '6px 0 16px' }} />
          <Field label="Current password" type="password" value={form.currentPassword} onChange={set('currentPassword')} required hint="Needed to confirm it's you" autoComplete="current-password" />
          <ErrorText>{error}</ErrorText>
          {done && <div style={{ color: C.good, fontSize: 'var(--fs-13, 13px)', fontWeight: 600, margin: '4px 0 12px' }}>{done}</div>}
          <Btn kind="primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Btn>
        </form>
      </Card>
    </div>
  );
}
