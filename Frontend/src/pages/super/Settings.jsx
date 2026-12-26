import { useEffect, useState } from 'react';
import superService from '../../services/superService';
import { Problem } from '../../components/Problem';
import { apiMessage } from '../../utils/apiMessage';
import { Btn, C, Card, ErrorText, Field, PageTitle } from './ui';

const row = { display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) auto', gap: 10, alignItems: 'end' };
const h2 = { margin: '0 0 12px', fontSize: 'var(--fs-15, 15px)', color: C.ink };

// Plans the super admin sells, who to call for help, and the days for trial and reminder.
export function Settings() {
  const [form, setForm] = useState(null);
  const [failed, setFailed] = useState('');
  const [error, setError] = useState('');
  const [state, setState] = useState(''); // '' | 'saving' | 'saved'

  function load() {
    setFailed('');
    superService.getSettings().then(setForm).catch((err) => setFailed(apiMessage(err, 'Could not load the settings. Check the internet and try again.')));
  }
  useEffect(load, []);

  const change = (patch) => {
    setState('');
    setForm((f) => ({ ...f, ...patch }));
  };
  const set = (k) => (e) => change({ [k]: e.target.value });
  const setPlan = (i, k) => (e) => change({ plans: form.plans.map((p, j) => (j === i ? { ...p, [k]: e.target.value } : p)) });

  async function save(e) {
    e.preventDefault();
    setState('saving');
    setError('');
    try {
      setForm(await superService.saveSettings({ ...form, plans: form.plans.map((p) => ({ ...p, price: p.price || 0 })) }));
      setState('saved');
    } catch (err) {
      setError(apiMessage(err, 'Could not save the settings. Check the internet and try again.'));
      setState('');
    }
  }

  if (failed) return <Problem onRetry={load}>{failed}</Problem>;
  if (!form) return <div style={{ color: C.muted }}>Loading…</div>;

  return (
    <form onSubmit={save} style={{ maxWidth: 720 }}>
      <PageTitle title="Plans & settings" subtitle="For every restaurant on your platform" />
      <Card style={{ marginBottom: 16 }}>
        <h2 style={h2}>Plans</h2>
        {form.plans.map((p, i) => (
          <div key={p._id || i} style={row}>
            <Field label="Name" value={p.name} onChange={setPlan(i, 'name')} required maxLength={40} />
            <Field label="Months" type="number" min={1} max={60} value={p.months} onChange={setPlan(i, 'months')} required />
            <Field label="Price ₹" type="number" min={0} value={p.price || ''} placeholder="0" onChange={setPlan(i, 'price')} />
            <Btn kind="danger" style={{ marginBottom: 14, minHeight: 42 }} onClick={() => window.confirm(`Remove the plan ${p.name || ''}? Restaurants keep the days they paid for.`) && change({ plans: form.plans.filter((_, j) => j !== i) })}>Remove</Btn>
          </div>
        ))}
        <Btn onClick={() => change({ plans: [...form.plans, { name: '', months: 1, price: '' }] })}>+ Add plan</Btn>
      </Card>
      <Card style={{ marginBottom: 16 }}>
        <h2 style={h2}>Support</h2>
        <Field label="Phone or WhatsApp" type="tel" value={form.supportPhone} onChange={set('supportPhone')} maxLength={20} />
        <Field label="Email" type="email" value={form.supportEmail} onChange={set('supportEmail')} maxLength={100} hint="The Help button of every restaurant opens WhatsApp to this phone number (the email only when there is no number). Owners also see these when their plan is ending." />
      </Card>
      <Card style={{ marginBottom: 16 }}>
        <h2 style={h2}>Free trial and reminder</h2>
        <Field label="Free trial (days)" type="number" min={0} max={365} value={form.trialDays} onChange={set('trialDays')} required hint="Fills the Paid until date when you add a restaurant. 0 = no trial." />
        <Field label="Remind the owner (days before the plan ends)" type="number" min={0} max={60} value={form.remindDays} onChange={set('remindDays')} required />
      </Card>
      <Card style={{ marginBottom: 16 }}>
        <h2 style={h2}>OTP test number</h2>
        <Field label="Mobile number" type="tel" value={form.otpTestPhone || ''} onChange={set('otpTestPhone')} maxLength={10} pattern="[6-9][0-9]{9}" title="10-digit mobile number" />
        <Field label="Test OTP (6 digits)" inputMode="numeric" autoComplete="off" value={form.otpTestCode || ''} onChange={set('otpTestCode')} maxLength={6} pattern="[0-9]{6}" title="6 digits" hint="To show the OTP without SMS. Then turn on the mobile number check in the restaurant's Tables & QR page. Until SMS is connected, only this number can order there. Empty = off." />
      </Card>
      <ErrorText>{error}</ErrorText>
      <Btn kind="primary" type="submit" disabled={state === 'saving'} style={{ minHeight: 44 }}>{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved ✓' : 'Save settings'}</Btn>
    </form>
  );
}
