import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import superService from '../../services/superService';
import { Btn, C, Card, Choice, ErrorText, Field, FormEnd, Modal, PageTitle, StatusBadge, dateInput, dateText, rupees } from './ui';
import { Problem } from '../../components/Problem';
import { useAction } from '../../hooks/useAction';
import { useCopy } from '../../hooks/useCopy';
import { GST_HINT, GST_RATES, rateOf } from '../../utils/gst';
import { UPI_KIND_HINT, UPI_KINDS } from '../../utils/payment';
import { saveFile } from '../../utils/saveFile';
import { say } from '../../utils/say';
import { apiMessage } from '../../utils/apiMessage';
import { ErrorList } from './Errors';
import { ChartStyle } from '../../components/admin/WaveChart';
import { EarnedProfit, moneyPerDay, wavesOf } from '../../components/admin/EarnedProfit';
import { STAFF_ROLES, roleLabel } from '../../utils/roles';

const DETAIL_FIELDS = ['name', 'city', 'ownerName', 'ownerPhone', 'ownerEmail', 'upiId', 'upiKind', 'address', 'gstin', 'gstPercent', 'fssai', 'logoUrl'];

export function RestaurantDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState({});
  const [saveState, setSaveState] = useState('');
  const [saveError, setSaveError] = useState('');
  const { run, busy, problem } = useAction();
  const [modal, setModal] = useState(null); // 'staff' | 'delete' | { password: user }

  function load() {
    setLoadError('');
    return superService
      .getRestaurant(id)
      .then((d) => {
        setData(d);
        setForm({ ...Object.fromEntries(DETAIL_FIELDS.map((k) => [k, d.restaurant[k] || ''])), gstPercent: String(rateOf(d.restaurant)), paidUntil: dateInput(d.restaurant.paidUntil) });
      })
      .catch((err) => setLoadError(apiMessage(err, 'Could not load this restaurant. Check the internet and try again.')));
  }

  useEffect(() => {
    load();
  }, [id]);

  if (loadError) return <Problem onRetry={load}>{loadError}</Problem>;
  if (!data) return <div style={{ color: C.muted, fontSize: 'var(--fs-14, 14px)' }}>Loading…</div>;

  const { restaurant, staff, stats, recentErrors } = data;
  const suspended = restaurant.status === 'suspended';
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function update(payload) {
    setSaveError('');
    try {
      await superService.updateRestaurant(id, payload);
      await load();
      return true;
    } catch (err) {
      setSaveError(apiMessage(err, 'Could not save the details. Check the internet and try again.'));
      return false;
    }
  }

  async function saveDetails(e) {
    e.preventDefault();
    setSaveState('saving');
    const ok = await update({ ...form, paidUntil: form.paidUntil || null });
    setSaveState(ok ? 'saved' : '');
    if (ok) setTimeout(() => setSaveState(''), 2000);
  }

  async function toggleSuspend() {
    if (!suspended && !window.confirm(`Suspend ${restaurant.name}? Their staff are signed out and customers can't order until you resume.`)) return;
    if (await run(() => superService.updateRestaurant(id, { status: suspended ? 'active' : 'suspended' }), `Could not ${suspended ? 'resume' : 'suspend'} ${restaurant.name}.`)) load();
  }

  async function toggleStaff(user) {
    if (await run(() => superService.updateStaff(id, user._id, { active: !user.active }), `Could not turn ${user.active ? 'off' : 'on'} the login for ${user.name}.`, user._id)) load();
  }

  async function removeStaff(user) {
    if (!window.confirm(`Remove the login for ${user.name} (${user.email})?`)) return;
    if (await run(() => superService.deleteStaff(id, user._id), `Could not remove the login for ${user.name}.`, user._id)) load();
  }

  const close = () => setModal(null);
  const saved = () => {
    close();
    load();
  };

  return (
    <div>
      {problem}
      <div onClick={() => navigate('/oracle')} style={{ fontSize: 'var(--fs-13, 13px)', color: C.muted, cursor: 'pointer', marginBottom: 10, fontWeight: 600 }}>
        ← All restaurants
      </div>
      <PageTitle
        title={<span>{restaurant.name} <span style={{ marginLeft: 8, verticalAlign: 'middle' }}><StatusBadge blockReason={restaurant.blockReason} /></span></span>}
        subtitle={`Added ${dateText(restaurant.createdAt)}`}
        action={
          <Btn kind={suspended ? 'dark' : 'danger'} disabled={busy()} onClick={toggleSuspend}>
            {suspended ? 'Resume restaurant' : 'Suspend restaurant'}
          </Btn>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 20 }}>
        {[
          ['Tables', stats.tables],
          ['Menu items', stats.menuItems],
          ['Paid orders (all time)', stats.paidOrders],
          ['Revenue (all time)', rupees(stats.lifetimeRevenue)],
        ].map(([label, value]) => (
          <Card key={label} style={{ padding: 16 }}>
            <div style={{ fontSize: 'var(--fs-12, 12px)', color: C.muted, fontWeight: 600 }}>{label}</div>
            <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 20, color: C.ink, marginTop: 4 }}>{value}</div>
          </Card>
        ))}
      </div>

      <MoneyGraph id={id} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(380px, 100%), 1fr))', gap: 20, alignItems: 'start' }}>
        <Card>
          <div style={{ fontSize: 'var(--fs-14, 14px)', color: C.body, marginBottom: 18 }}>
            {restaurant.plan && <>{restaurant.plan} plan. </>}Paid until <b style={{ color: C.ink }}>{dateText(restaurant.paidUntil)}</b>. Access stops automatically after this date.
          </div>
          <Renew restaurant={restaurant} onDone={load} />

          <SectionTitle>Details</SectionTitle>
          <form onSubmit={saveDetails}>
            <Field label="Restaurant name" value={form.name} onChange={set('name')} required />
            <div style={two}>
              <Field label="City" value={form.city} onChange={set('city')} />
              <Field label="Paid until" type="date" value={form.paidUntil} onChange={set('paidUntil')} hint="Empty = no expiry" />
            </div>
            <div style={two}>
              <Field label="Owner name" value={form.ownerName} onChange={set('ownerName')} />
              <Field label="Owner phone" value={form.ownerPhone} onChange={set('ownerPhone')} />
            </div>
            <Field label="Owner email" type="email" value={form.ownerEmail} onChange={set('ownerEmail')} />
            <Field label="Address (printed on bill)" value={form.address} onChange={set('address')} />
            <div style={two}>
              <Field label="GSTIN" value={form.gstin} onChange={set('gstin')} hint="Empty = no GST on the bill" />
              <Field label="FSSAI number" value={form.fssai} onChange={set('fssai')} hint="14 digits" />
            </div>
            <Choice label="GST rate" value={form.gstPercent} onChange={set('gstPercent')} options={GST_RATES} hint={GST_HINT} />
            <Field label="UPI ID" value={form.upiId} onChange={set('upiId')} hint="Customers pay this on the bill, e.g. name@okaxis. Empty = pay at counter." />
            <Choice label="UPI ID type" value={form.upiKind} onChange={set('upiKind')} options={UPI_KINDS} hint={UPI_KIND_HINT} />
            <Field label="Logo link" value={form.logoUrl} onChange={set('logoUrl')} hint="https://… image, shown on top of the bill. Empty = no logo." />
            <ErrorText>{saveError}</ErrorText>
            <Btn kind="dark" type="submit" disabled={saveState === 'saving'}>
              {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved ✓' : 'Save details'}
            </Btn>
          </form>
        </Card>

        <div style={{ display: 'grid', gap: 20 }}>
          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <SectionTitle>Logins ({staff.length})</SectionTitle>
              <Btn kind="primary" onClick={() => setModal('staff')}>+ Add login</Btn>
            </div>
            {staff.map((u) => (
              <div key={u._id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: `1px solid ${C.line}` }}>
                <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 'var(--fs-14, 14px)', color: u.active ? C.ink : C.muted }}>
                    {u.name} <span style={{ fontSize: 'var(--fs-12, 12px)', fontWeight: 600, color: C.muted }}>· {roleLabel(u.role)}{u.outlets?.length > 1 ? ` · ${u.outlets.length} outlets` : ''}{u.active ? '' : ' · off'}</span>
                  </div>
                  <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.email}</div>
                </div>
                <Btn onClick={() => setModal({ edit: u })}>Edit</Btn>
                <Btn onClick={() => setModal({ password: u })}>Reset password</Btn>
                <Btn disabled={busy(u._id)} onClick={() => toggleStaff(u)}>{u.active ? 'Turn off' : 'Turn on'}</Btn>
                <Btn kind="danger" disabled={busy(u._id)} onClick={() => removeStaff(u)}>Remove</Btn>
              </div>
            ))}
          </Card>

          <ShareLogin restaurant={restaurant} admin={staff.find((u) => u.role === 'admin')} />

          <Card>
            <SectionTitle>Recent errors</SectionTitle>
            <ErrorList errors={recentErrors} />
          </Card>

          <Card style={{ borderColor: C.accentSoft }}>
            <SectionTitle>Delete restaurant</SectionTitle>
            <div style={{ fontSize: 'var(--fs-13, 13px)', color: C.body, marginBottom: 12 }}>
              Permanently deletes {restaurant.name} with all its tables, menu, orders and logins. Only its bills are kept. This can't be undone. To pause it instead, use Suspend.
            </div>
            <Btn kind="danger" onClick={() => setModal('delete')}>Delete permanently…</Btn>
          </Card>
        </div>
      </div>

      {modal === 'staff' && <AddLogin restaurantId={id} onClose={close} onDone={saved} />}
      {modal?.edit && <EditLogin restaurantId={id} user={modal.edit} onClose={close} onSaved={saved} />}
      {modal?.password && <ResetPassword restaurantId={id} user={modal.password} onClose={close} />}
      {modal === 'delete' && <DeleteRestaurant restaurant={restaurant} onClose={close} onDeleted={() => navigate('/oracle')} />}
    </div>
  );
}

const two = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 };
const select = { width: '100%', padding: '10px 12px', borderRadius: 10, border: `1.5px solid ${C.line}`, fontSize: 'var(--fs-14, 14px)', fontFamily: 'inherit' };

// Earned and profit of this restaurant. ponytail: loads every restaurant's earnings and keeps one; ask the server for one when there are many.
function MoneyGraph({ id }) {
  const [span, setSpan] = useState('30');
  const [got, setGot] = useState(null);
  const [error, setError] = useState('');

  function load() {
    let old = false; // a slow answer for the other dates must not win
    const from = new Date();
    if (span === '30') from.setDate(from.getDate() - 29);
    else from.setFullYear(from.getFullYear(), from.getMonth() - 11, 1);
    const iso = (d) => d.toLocaleDateString('en-CA');
    setGot(null);
    setError('');
    superService.getEarnings(iso(from), iso(new Date()))
      .then((d) => !old && setGot({ days: d.days, r: d.restaurants.find((x) => x.id === id) }))
      .catch((err) => !old && setError(apiMessage(err, 'Could not load the earnings. Check the internet and try again.')));
    return () => { old = true; };
  }
  useEffect(load, [id, span]);

  const r = got?.r;
  const graph = r && moneyPerDay(got.days, [r]);
  return (
    <Card style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
        <SectionTitle>Earnings and profit</SectionTitle>
        <ChartStyle value={span} options={[['30', '30 days'], ['12', '12 months']]} onChange={setSpan} />
      </div>
      {error ? <Problem onRetry={load}>{error}</Problem> : !r ? <div style={{ color: C.muted, minHeight: 200 }}>Loading…</div> : (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 28px', marginBottom: 12 }}>
            {[['Earned', r.sales], ['Raw material', r.rawCost], ['Expenses', r.expenses], ['Profit', r.profit - r.expenses]].map(([label, v]) => (
              <div key={label}>
                <div style={{ fontSize: 'var(--fs-12, 12px)', color: C.muted, fontWeight: 600 }}>{label}</div>
                <div style={{ fontWeight: 800, fontSize: 20, color: v < 0 ? C.accentInk : C.ink }}>{rupees(v)}</div>
              </div>
            ))}
          </div>
          {r.sales ? <EarnedProfit {...wavesOf(graph.days, graph.byMonth)} /> : <div style={{ color: C.muted }}>No paid orders in these dates.</div>}
          <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: C.muted, marginTop: 8 }}>Profit above = earned without GST, raw material and expenses. The graph shows profit before expenses.</div>
        </>
      )}
    </Card>
  );
}

// The owner paid: pick the plan, and the paid-until date moves on by its months.
function Renew({ restaurant, onDone }) {
  const [plans, setPlans] = useState([]);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState('');
  const { run, busy, problem } = useAction();
  function loadPlans() {
    setFailed(false);
    superService.getSettings().then((s) => { setPlans(s.plans); setPicked((s.plans.find((p) => p.name === restaurant.plan) || s.plans[0])?._id || ''); }).catch(() => setFailed(true));
  }
  useEffect(loadPlans, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function renew() {
    const plan = plans.find((p) => p._id === picked);
    if (!window.confirm(`Renew ${restaurant.name} with ${plan.name} (${plan.months} ${plan.months === 1 ? 'month' : 'months'}${plan.price ? `, ${rupees(plan.price)}` : ''})? Do this after they have paid you.`)) return;
    if (await run(() => superService.renewRestaurant(restaurant._id, picked), 'Could not renew the plan.')) onDone();
  }

  if (failed) return <Problem onRetry={loadPlans}>Could not load the plans.</Problem>;
  if (!plans.length) return null;
  return (
    <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
      {problem}
      <select aria-label="Plan" value={picked} onChange={(e) => setPicked(e.target.value)} style={{ ...select, flex: 1, minWidth: 0 }}>
        {plans.map((p) => <option key={p._id} value={p._id}>{p.name}, {p.months} {p.months === 1 ? 'month' : 'months'}{p.price ? `, ${rupees(p.price)}` : ''}</option>)}
      </select>
      <Btn kind="primary" disabled={busy()} onClick={renew}>Renew</Btn>
    </div>
  );
}

// The link to hand the owner: opens the staff login with their email filled in.
function ShareLogin({ restaurant, admin }) {
  const link = `${window.location.origin}/login${admin ? `?email=${encodeURIComponent(admin.email)}` : ''}`;
  const message = `Your ${restaurant.name} panel: ${link}${admin ? `\nLogin email: ${admin.email}` : ''}`;
  const phone = (restaurant.ownerPhone || '').replace(/\D/g, '');

  const [copied, copy] = useCopy(message, 2000);

  return (
    <Card>
      <SectionTitle>Share login link with owner</SectionTitle>
      <div style={{ fontSize: 'var(--fs-13-5, 13.5px)', color: C.ink, background: 'var(--soft, #F5F5F5)', borderRadius: 10, padding: '10px 12px', wordBreak: 'break-all', marginBottom: 12 }}>{link}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn kind="dark" onClick={copy}>{copied ? 'Copied ✓' : 'Copy link + email'}</Btn>
        {phone && (
          <Btn onClick={() => window.open(`https://wa.me/${phone.length === 10 ? `91${phone}` : phone}?text=${encodeURIComponent(message)}`, '_blank')}>
            Send on WhatsApp
          </Btn>
        )}
      </div>
      <div style={{ fontSize: 'var(--fs-12, 12px)', color: C.muted, marginTop: 10 }}>Send the password separately. Use Reset password above if they don't have it.</div>
    </Card>
  );
}

function SectionTitle({ children }) {
  return <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 'var(--fs-15, 15px)', color: C.ink, marginBottom: 12 }}>{children}</div>;
}

function AddLogin({ restaurantId, onClose, onDone }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'chef' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { linkSent } = await superService.addStaff(restaurantId, form);
      say(linkSent ? `${form.name} must open the link sent to ${form.email.trim()}, then can sign in` : `${form.name} added`);
      onDone();
    } catch (err) {
      setError(apiMessage(err, 'Could not add the login'));
      setSaving(false);
    }
  }

  return (
    <Modal title="Add a login" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Name" value={form.name} onChange={set('name')} required autoFocus />
        <Field label="Email" type="email" value={form.email} onChange={set('email')} required />
        <Field label="Password" type="text" value={form.password} onChange={set('password')} required minLength={8} />
        <label style={{ display: 'block', marginBottom: 14 }}>
          <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: C.body, marginBottom: 6 }}>Role</div>
          <select value={form.role} onChange={set('role')} style={select}>
            {STAFF_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label} — {r.hint}</option>)}
          </select>
        </label>
        <FormEnd error={error} onCancel={onClose} disabled={saving}>{saving ? 'Adding…' : 'Add login'}</FormEnd>
      </form>
    </Modal>
  );
}

// Change a login's name, email (what they sign in with) or role.
function EditLogin({ restaurantId, user, onClose, onSaved }) {
  const [form, setForm] = useState({ name: user.name, email: user.email, role: user.role });
  const [others, setOthers] = useState(null); // the other restaurants, for an owner of several
  const [outlets, setOutlets] = useState((user.outlets || []).filter((o) => o !== restaurantId));
  const [noList, setNoList] = useState(false);
  function loadOthers() {
    setNoList(false);
    superService.listRestaurants().then((l) => setOthers(l.filter((r) => r._id !== restaurantId))).catch(() => setNoList(true));
  }
  useEffect(loadOthers, [restaurantId]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { link } = await superService.updateStaff(restaurantId, user._id, { ...form, ...(others && form.role === 'admin' ? { outlets } : {}) });
      if (link && !link.sent) { setSaving(false); return setError(`The email was not changed. ${link.reason || 'Please try again.'}`); }
      if (link) say(`Saved. The new email works after the link sent to ${link.to} is opened`);
      onSaved();
    } catch (err) {
      setError(apiMessage(err, 'Could not save this login. Check the internet and try again.'));
      setSaving(false);
    }
  }

  return (
    <Modal title={`Edit login · ${user.name}`} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Name" value={form.name} onChange={set('name')} required />
        <Field label="Login email" type="email" value={form.email} onChange={set('email')} required />
        <label style={{ display: 'block', fontSize: 'var(--fs-13, 13px)', fontWeight: 600, color: C.body, marginBottom: 6 }}>Role</label>
        <select value={form.role} onChange={set('role')} style={{ ...select, marginBottom: 14 }}>
          {STAFF_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        {form.role === 'admin' && noList && <Problem onRetry={loadOthers}>Could not load the other restaurants. What this owner has now stays the same.</Problem>}
        {form.role === 'admin' && others?.length > 0 && (
          <fieldset style={{ border: `1.5px solid ${C.line}`, borderRadius: 10, padding: '6px 12px', margin: '0 0 14px', maxHeight: 200, overflowY: 'auto' }}>
            <legend style={{ fontSize: 'var(--fs-13, 13px)', fontWeight: 600, color: C.body, padding: '0 6px' }}>Also owns (full admin access there too)</legend>
            {others.map((r) => (
              <label key={r._id} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 'var(--fs-14, 14px)', color: C.ink, cursor: 'pointer' }}>
                <input type="checkbox" checked={outlets.includes(r._id)} onChange={(e) => setOutlets(e.target.checked ? [...outlets, r._id] : outlets.filter((o) => o !== r._id))} style={{ width: 18, height: 18 }} />
                {r.name}{r.city ? `, ${r.city}` : ''}
              </label>
            ))}
          </fieldset>
        )}
        <FormEnd error={error} onCancel={onClose} disabled={saving}>{saving ? 'Saving…' : 'Save'}</FormEnd>
      </form>
    </Modal>
  );
}

function ResetPassword({ restaurantId, user, onClose }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await superService.updateStaff(restaurantId, user._id, { password });
      setDone(true);
    } catch (err) {
      setError(apiMessage(err, 'Could not reset the password. Check the internet and try again.'));
      setSaving(false);
    }
  }

  return (
    <Modal title={`Reset password for ${user.name}`} onClose={onClose}>
      {done ? (
        <>
          <div style={{ fontSize: 'var(--fs-14, 14px)', color: C.body, marginBottom: 16 }}>Password changed. Share the new one with {user.name}.</div>
          <Btn kind="dark" onClick={onClose}>Done</Btn>
        </>
      ) : (
        <form onSubmit={submit}>
          <Field label="New password" type="text" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoFocus />
          <FormEnd error={error} onCancel={onClose} disabled={saving}>{saving ? 'Saving…' : 'Set password'}</FormEnd>
        </form>
      )}
    </Modal>
  );
}

function DeleteRestaurant({ restaurant, onClose, onDeleted }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [bills, setBills] = useState(''); // '' | 'busy' | 'saved'

  async function download() {
    setBills('busy');
    setError('');
    try {
      saveFile(await superService.downloadBills(restaurant._id), `bills-${restaurant.name.replace(/[^\w-]+/g, '-')}.csv`);
      setBills('saved');
    } catch (err) {
      setError(apiMessage(err, 'Could not download the bills. Check the internet and try again.'));
      setBills('');
    }
  }

  async function submit(e) {
    e.preventDefault();
    setDeleting(true);
    try {
      await superService.deleteRestaurant(restaurant._id, typed);
      onDeleted();
    } catch (err) {
      setError(apiMessage(err, 'Could not delete'));
      setDeleting(false);
    }
  }

  return (
    <Modal title={`Delete ${restaurant.name}?`} onClose={onClose}>
      <form onSubmit={submit}>
        <div style={{ fontSize: 'var(--fs-13-5, 13.5px)', color: C.body, marginBottom: 14 }}>
          This permanently deletes every table, menu item, order and login of this restaurant. Its bills stay in the database, but this app can't show them any more, so keep the file.
        </div>
        <Btn kind="dark" onClick={download} disabled={bills === 'busy'} style={{ width: '100%', minHeight: 44, marginBottom: 14 }}>{bills === 'busy' ? 'Downloading…' : bills ? 'Downloaded. Download again' : '1. Download all bills'}</Btn>
        <div style={{ fontSize: 'var(--fs-13-5, 13.5px)', color: C.body, marginBottom: 14 }}>2. Type <b>{restaurant.name}</b> to confirm.</div>
        <Field label="Restaurant name" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
        <FormEnd error={error} onCancel={onClose} disabled={bills !== 'saved' || typed !== restaurant.name || deleting}>{deleting ? 'Deleting…' : 'Delete permanently'}</FormEnd>
      </form>
    </Modal>
  );
}
