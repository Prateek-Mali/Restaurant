import { useEffect, useState } from 'react';
import restaurantService from '../../services/restaurantService';
import { Problem } from '../../components/Problem';
import { PhotoPicker, isUploaded } from '../../components/admin/PhotoPicker';
import tableService from '../../services/tableService';
import { THEMES, applyTheme, themeName } from '../../utils/theme';
import { useAuth } from '../../hooks/useAuth';
import { apiMessage } from '../../utils/apiMessage';
import { GST_HINT, GST_RATES } from '../../utils/gst';
import { UPI_KIND_HINT, UPI_KINDS } from '../../utils/payment';
import { Btn, C, Card, Choice, ErrorText, Field, PageTitle, dateText } from '../super/ui';

const FIELDS = ['name', 'ownerName', 'ownerPhone', 'ownerEmail', 'city', 'address', 'gstin', 'gstPercent', 'fssai', 'upiId', 'upiKind', 'logoUrl', 'phone', 'openAt', 'closeAt', 'discountLimit', 'chefBills'];
const two = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', columnGap: 12 };

// The look of every screen of this restaurant (admin, staff, customer phones). Saved at once.
function Look() {
  const [look, setLook] = useState(() => themeName(localStorage.getItem('theme')));
  const [error, setError] = useState('');
  async function pick(next) {
    const before = look;
    const show = (t) => { setLook(t); applyTheme(t); };
    setError('');
    show(next);
    try {
      await tableService.setTheme(next);
    } catch (err) {
      show(before); // not saved: never show colours the restaurant doesn't have
      setError(apiMessage(err, 'Could not change the look. Check the internet and try again.'));
    }
  }
  return (
    <Card style={{ marginTop: 16 }}>
      <Choice label="Look" value={look} onChange={(e) => pick(e.target.value)} options={THEMES} hint="Changes at once, for your staff and customers too" />
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

// The owner's own restaurant details: what is printed on the bill, where UPI money goes, the logo.
export function Details() {
  const { setUser } = useAuth();
  const [data, setData] = useState(null);
  const [form, setForm] = useState({});
  const [failed, setFailed] = useState('');
  const [error, setError] = useState('');
  const [state, setState] = useState(''); // '' | 'saving' | 'saved'
  const [uploading, setUploading] = useState(false);

  function show(r) {
    setData(r);
    setForm(Object.fromEntries(FIELDS.map((f) => [f, r[f]])));
  }
  function load() {
    setFailed('');
    restaurantService.getMine().then(show).catch((err) => setFailed(apiMessage(err, 'Could not load the restaurant details. Check the internet and try again.')));
  }
  useEffect(load, []);

  const put = (k, v) => {
    setState('');
    setForm((f) => ({ ...f, [k]: v }));
  };
  const set = (k) => (e) => put(k, e.target.value);

  async function save(e) {
    e.preventDefault();
    if (form.upiId.trim() !== data.upiId && !window.confirm(form.upiId.trim() ? `Customers will pay to ${form.upiId.trim()}. Is this UPI ID right?` : 'Remove the UPI ID? Customers will be told to pay at the counter.')) return;
    if (form.gstPercent !== data.gstPercent && !window.confirm(`New bills will use ${form.gstPercent}% GST. Bills already made stay as they are. Is this right?`)) return;
    setState('saving');
    setError('');
    try {
      const r = await restaurantService.updateMine(form);
      show(r);
      setUser((u) => ({ ...u, restaurant: { ...u.restaurant, name: r.name } })); // the name in the side menu
      setState('saved');
    } catch (err) {
      setError(apiMessage(err, 'Could not save the details. Check the internet and try again.'));
      setState('');
    }
  }

  if (failed) return <Problem onRetry={load}>{failed}</Problem>;
  if (!data) return <div style={{ color: C.muted }}>Loading…</div>;
  const support = [data.supportPhone, data.supportEmail].filter(Boolean).join(' or ');

  return (
    <div style={{ maxWidth: 720 }}>
      <PageTitle title="Restaurant details" subtitle="Your name, address and tax numbers are printed on every bill" />
      {(data.plan || data.paidUntil || support) && <Card style={{ marginBottom: 16 }}>
        <div style={{ color: C.body }}>
          {data.plan && <>Plan: <b style={{ color: C.ink }}>{data.plan}</b>. </>}
          {(data.plan || data.paidUntil) && <>Paid until: <b style={{ color: C.ink }}>{dateText(data.paidUntil)}</b>.</>}
          {support && <> To renew or get help: <b style={{ color: C.ink }}>{support}</b></>}
        </div>
      </Card>}
      <Card>
        <form onSubmit={save}>
          <div id="hours" style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: '14px 14px 0', marginBottom: 16 }}>
            <b style={{ color: C.ink }}>Opening hours</b>
            {!(data.openAt && data.closeAt) && <div role="status" style={{ color: '#A3341F', fontWeight: 600, marginTop: 4 }}>Not set yet, so customers can&apos;t order for pickup.</div>}
            <div style={{ ...two, marginTop: 10 }}>
              <Field label="Opens at" type="time" value={form.openAt} onChange={set('openAt')} hint="Every day. Customers can book and pick up only in these hours." />
              <Field label="Closes at" type="time" value={form.closeAt} onChange={set('closeAt')} hint="After midnight is fine, e.g. 01:00 am" />
            </div>
            <Btn kind="primary" type="submit" disabled={state === 'saving' || uploading} style={{ minHeight: 44, marginBottom: 14 }}>{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved ✓' : 'Save hours'}</Btn>
            <ErrorText>{error}</ErrorText>
          </div>
          <Field label="Restaurant name" value={form.name} onChange={set('name')} required maxLength={100} />
          <Field label="Address (printed on bill)" value={form.address} onChange={set('address')} maxLength={300} />
          <div style={two}>
            <Field label="City" value={form.city} onChange={set('city')} maxLength={60} />
            <Field label="UPI ID" value={form.upiId} onChange={set('upiId')} hint="Customers pay this, e.g. name@okaxis. Empty = pay at counter." />
            <Choice label="UPI ID type" value={form.upiKind} onChange={set('upiKind')} options={UPI_KINDS} hint={UPI_KIND_HINT} />
            <Field label="GSTIN" value={form.gstin} onChange={set('gstin')} hint="Empty = no GST on the bill" />
            <Choice label="GST rate" value={form.gstPercent} onChange={set('gstPercent')} options={GST_RATES} hint={GST_HINT} />
            <Field label="Biggest discount without the admin (%)" type="number" min="0" max="100" step="1" value={form.discountLimit} onChange={set('discountLimit')} hint="Above this a reason and the admin's payment PIN are needed" />
            <Choice label="Chef may take payments" value={form.chefBills} onChange={set('chefBills')} options={[['', 'No'], ['yes', 'Yes']]} hint="Yes also lets the chef give discounts and make quick bills" />
            <Field label="FSSAI number" value={form.fssai} onChange={set('fssai')} hint="14 digits" />
            <Field label="Owner name" value={form.ownerName} onChange={set('ownerName')} maxLength={100} />
            <Field label="Owner phone" type="tel" value={form.ownerPhone} onChange={set('ownerPhone')} maxLength={20} />
          </div>
          <Field label="Owner email" type="email" value={form.ownerEmail} onChange={set('ownerEmail')} maxLength={100} />
          <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: C.body, marginBottom: 6 }}>Logo (shown on the bill)</div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
            {form.logoUrl && <img src={form.logoUrl} alt="Logo" style={{ maxWidth: 140, maxHeight: 72, objectFit: 'contain' }} />}
            <PhotoPicker word="logo" value={form.logoUrl} onPick={(url) => put('logoUrl', url)} onBusy={setUploading} />
          </div>
          <Field label="Or paste a logo link" value={isUploaded(form.logoUrl) ? '' : form.logoUrl} onChange={set('logoUrl')} placeholder="https://" />
          <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 14, margin: '4px 0 14px' }}>
            <b style={{ color: C.ink }}>Your website</b>
            <div style={{ color: C.body, marginTop: 4 }}>
              Customers see your menu and book a table here: <a href={`/r/${data.id}`} target="_blank" rel="noreferrer" style={{ color: C.ink, fontWeight: 600, overflowWrap: 'anywhere' }}>{`${window.location.origin}/r/${data.id}`}</a>
            </div>
          </div>
          <Field label="Public phone" type="tel" value={form.phone} onChange={set('phone')} maxLength={16} hint="Everyone can see this number on your website. Empty = not shown" />
          <ErrorText>{error}</ErrorText>
          <Btn kind="primary" type="submit" disabled={state === 'saving' || uploading} style={{ minHeight: 44 }}>{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved ✓' : 'Save details'}</Btn>
        </form>
      </Card>
      <Look />
    </div>
  );
}
