import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import superService from '../../services/superService';
import { Btn, C, Card, Field, FormEnd, Modal, PageTitle, StatusBadge, dateText, rupees, timeAgo } from './ui';
import { Problem } from '../../components/Problem';
import { useAction } from '../../hooks/useAction';
import { apiMessage } from '../../utils/apiMessage';

const EMPTY = { name: '', city: '', ownerName: '', ownerPhone: '', ownerEmail: '', paidUntil: '', adminName: '', adminEmail: '', adminPassword: '' };

export function Restaurants() {
  const navigate = useNavigate();
  const [restaurants, setRestaurants] = useState([]);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [adding, setAdding] = useState(false);
  const { run, busy, problem } = useAction();

  function load() {
    return Promise.all([superService.listRestaurants(), superService.getHealth()])
      .then(([list, h]) => {
        setRestaurants(list);
        setHealth(h);
        setLoadError('');
      })
      .catch((err) => setLoadError(apiMessage(err, 'Could not load the restaurants. Check the internet and try again.')))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleSuspend(r) {
    const next = r.status === 'suspended' ? 'active' : 'suspended';
    if (next === 'suspended' && !window.confirm(`Suspend ${r.name}? Their staff are signed out and customers can't order until you resume.`)) return;
    if (await run(() => superService.updateRestaurant(r._id, { status: next }), `Could not ${next === 'active' ? 'resume' : 'suspend'} ${r.name}.`, r._id)) load();
  }

  const todayRevenue = restaurants.reduce((sum, r) => sum + r.stats.revenueToday, 0);

  return (
    <div>
      {problem}
      <PageTitle
        title="Restaurants"
        subtitle="Every restaurant on your platform, with live numbers"
        action={<Btn kind="primary" onClick={() => setAdding(true)}>+ Add restaurant</Btn>}
      />

      {health && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 20 }}>
          <Stat label="Restaurants" value={`${health.activeRestaurants} active / ${health.restaurants}`} />
          <Stat label="Orders today" value={health.ordersToday} />
          <Stat label="Revenue today" value={rupees(todayRevenue)} />
          <Stat label="Errors (24 h)" value={health.errors24h} alert={health.errors24h > 0} onClick={() => navigate('/oracle/errors')} />
          <Stat
            label="Server"
            value={health.database === 'connected' ? 'Healthy' : `DB ${health.database}`}
            alert={health.database !== 'connected'}
            note={`Up ${Math.round(health.uptimeSeconds / 3600)} h · ${health.memoryMb} MB`}
          />
        </div>
      )}

      {loadError && <Problem onRetry={load}>{loadError}</Problem>}

      {(!loadError || restaurants.length > 0) && <Card style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 24, color: C.muted, fontSize: 'var(--fs-14, 14px)' }}>Loading…</div>
        ) : restaurants.length === 0 ? (
          <div style={{ padding: 32, color: C.muted, fontSize: 'var(--fs-14, 14px)', textAlign: 'center' }}>No restaurants yet. Add your first one.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 900, borderCollapse: 'collapse', fontSize: 'var(--fs-13-5, 13.5px)' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: C.muted, fontSize: 'var(--fs-12, 12px)' }}>
                {['Restaurant', 'Status', 'Paid until', 'Tables', 'Orders today', 'Revenue today', 'Last order', 'Errors 24 h', ''].map((h) => (
                  <th key={h} style={{ padding: '10px 14px', fontWeight: 600 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {restaurants.map((r) => (
                <tr key={r._id} style={{ borderTop: `1px solid ${C.line}`, color: C.ink }}>
                  <td style={cell}>
                    <div onClick={() => navigate(`/oracle/restaurants/${r._id}`)} style={{ fontWeight: 700, cursor: 'pointer' }}>{r.name}</div>
                    <div style={{ fontSize: 'var(--fs-12, 12px)', color: C.muted }}>{[r.city, r.ownerName, r.ownerPhone].filter(Boolean).join(' · ') || '—'}</div>
                  </td>
                  <td style={cell}><StatusBadge blockReason={r.blockReason} /></td>
                  <td style={cell}>{dateText(r.paidUntil)}{r.plan && <div style={{ fontSize: 'var(--fs-12, 12px)', color: C.muted }}>{r.plan}</div>}</td>
                  <td style={cell}>{r.stats.tables}</td>
                  <td style={cell}>{r.stats.ordersToday}</td>
                  <td style={cell}>{rupees(r.stats.revenueToday)}</td>
                  <td style={cell}>{timeAgo(r.stats.lastOrderAt)}</td>
                  <td style={{ ...cell, color: r.stats.errors24h ? C.accentInk : C.muted, fontWeight: r.stats.errors24h ? 700 : 400 }}>{r.stats.errors24h}</td>
                  <td style={{ ...cell, whiteSpace: 'nowrap', textAlign: 'right' }}>
                    <Btn onClick={() => navigate(`/oracle/restaurants/${r._id}`)} style={{ marginRight: 6 }}>Manage</Btn>
                    <Btn kind={r.status === 'suspended' ? 'dark' : 'danger'} disabled={busy(r._id)} onClick={() => toggleSuspend(r)}>
                      {r.status === 'suspended' ? 'Resume' : 'Suspend'}
                    </Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </Card>}

      {adding && (
        <AddRestaurant
          onClose={() => setAdding(false)}
          onCreated={(r) => {
            setAdding(false);
            navigate(`/oracle/restaurants/${r._id}`);
          }}
        />
      )}
    </div>
  );
}

const cell = { padding: '12px 14px', verticalAlign: 'middle' };

function Stat({ label, value, note, alert, onClick }) {
  return (
    <Card style={{ padding: 16, cursor: onClick ? 'pointer' : 'default', borderColor: alert ? C.accent : C.line }}>
      <div style={{ fontSize: 'var(--fs-12, 12px)', color: C.muted, fontWeight: 600 }}>{label}</div>
      <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 20, color: alert ? C.accentInk : C.ink, marginTop: 4 }} onClick={onClick}>
        {value}
      </div>
      {note && <div style={{ fontSize: 'var(--fs-11-5, 11.5px)', color: C.muted, marginTop: 2 }}>{note}</div>}
    </Card>
  );
}

function AddRestaurant({ onClose, onCreated }) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // The free trial fills "Paid until"; it can still be changed or emptied.
  useEffect(() => {
    superService.getSettings().then(({ trialDays }) => {
      if (trialDays) setForm((f) => ({ ...f, paidUntil: f.paidUntil || new Date(Date.now() + trialDays * 864e5).toLocaleDateString('en-CA') }));
    }).catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { adminName, adminEmail, adminPassword, ...details } = form;
      const restaurant = await superService.createRestaurant({
        ...details,
        paidUntil: form.paidUntil || null,
        admin: { name: adminName || form.ownerName || 'Owner', email: adminEmail, password: adminPassword },
      });
      onCreated(restaurant);
    } catch (err) {
      setError(apiMessage(err, 'Could not create the restaurant. Check the internet and try again.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Add a restaurant" onClose={onClose} width={520}>
      <form onSubmit={submit}>
        <Field label="Restaurant name" value={form.name} onChange={set('name')} required autoFocus />
        <div style={two}>
          <Field label="City" value={form.city} onChange={set('city')} />
          <Field label="Paid until" type="date" value={form.paidUntil} onChange={set('paidUntil')} hint="Leave empty for no expiry" />
        </div>
        <div style={two}>
          <Field label="Owner name" value={form.ownerName} onChange={set('ownerName')} />
          <Field label="Owner phone" value={form.ownerPhone} onChange={set('ownerPhone')} />
        </div>
        <Field label="Owner email (for your records)" type="email" value={form.ownerEmail} onChange={set('ownerEmail')} />

        <div style={{ fontWeight: 800, fontSize: 'var(--fs-14, 14px)', color: C.ink, margin: '8px 0 12px', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>Their admin login</div>
        <Field label="Name" value={form.adminName} onChange={set('adminName')} placeholder={form.ownerName || 'Owner'} />
        <div style={two}>
          <Field label="Login email" type="email" value={form.adminEmail} onChange={set('adminEmail')} required />
          <Field label="Password" type="text" value={form.adminPassword} onChange={set('adminPassword')} required minLength={8} hint="Share this with the owner" />
        </div>

        <FormEnd error={error} onCancel={onClose} disabled={saving}>{saving ? 'Creating…' : 'Create restaurant'}</FormEnd>
      </form>
    </Modal>
  );
}

const two = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 };
