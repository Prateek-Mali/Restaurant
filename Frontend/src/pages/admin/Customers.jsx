import { useEffect, useState } from 'react';
import customerService from '../../services/customerService';
import { nth } from '../../components/chef/CustomerPhone';
import { Problem } from '../../components/Problem';
import { apiMessage } from '../../utils/apiMessage';
import { formatCurrency } from '../../utils/formatCurrency';
import { Btn, C, Card, ErrorText, Field, PageTitle } from '../super/ui';

const SORT = { last: 'Came last', visits: 'Most visits', spent: 'Spent most' };
const quiet = { color: C.muted, fontSize: 'var(--fs-13, 13px)' };
const input = { font: 'inherit', fontSize: 16, color: C.ink, minHeight: 44, width: '100%', boxSizing: 'border-box', padding: '0 10px', borderRadius: 10, border: `1.5px solid ${C.line}`, background: '#FFFFFF' };

// Mobile numbers on paid bills: how often each came and what they spent. And the reward for coming back.
export function Customers() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('last');

  function load() {
    setFailed(false);
    customerService.list().then(setData).catch(() => setFailed(true));
  }
  useEffect(load, []);

  const all = data?.customers || [];
  const digits = search.replace(/\D/g, '');
  const shown = all.filter((c) => c.phone.includes(digits)).sort((a, b) => (sort === 'last' ? new Date(b.last) - new Date(a.last) : b[sort] - a[sort]));
  const back = all.filter((c) => c.visits > 1).length;
  return (
    <div style={{ maxWidth: 720 }}>
      <PageTitle title="Customers" subtitle="Everyone whose mobile number is on a paid bill. Bills of one day count as one visit." />
      {failed && <Problem onRetry={load}>Could not load the customers. Check the internet and try again.</Problem>}
      {!data && !failed && <div style={quiet}>Loading…</div>}
      {data && (
        <>
          <Reward reward={data.reward} onSaved={(reward) => setData({ ...data, reward })} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, margin: '16px 0 14px' }}>
            <input type="tel" aria-label="Search mobile number" placeholder="Mobile number" value={search} onChange={(e) => setSearch(e.target.value)} maxLength={16} style={input} />
            <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} style={input}>
              {Object.entries(SORT).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
            </select>
          </div>
          {all.length > 0 && <div style={{ ...quiet, marginBottom: 8 }}>{all.length} {all.length === 1 ? 'customer' : 'customers'}, {back} came more than once{data.more ? '. Only the latest are shown' : ''}</div>}
          <Card style={{ padding: '6px 20px' }}>
            {!shown.length && <div style={{ ...quiet, padding: '14px 0' }}>{all.length ? 'No customer with this number.' : 'No customers yet. In Payments, type the customer\'s mobile number before you mark the bill paid.'}</div>}
            {shown.map((c, i) => (
              <div key={c.phone} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 0', borderTop: i ? `1px solid ${C.line}` : 0, color: C.ink }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{c.phone}</span>
                  <span style={{ ...quiet, display: 'block' }}>{c.visits} {c.visits === 1 ? 'visit' : 'visits'}, last came {new Date(c.came || c.last).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
                </span>
                <span style={{ fontWeight: 700 }}>{formatCurrency(c.spent)}</span>
              </div>
            ))}
          </Card>
        </>
      )}
    </div>
  );
}

function Reward({ reward, onSaved }) {
  const [every, setEvery] = useState(String(reward?.every || 5));
  const [amount, setAmount] = useState(String(reward?.amount || 100));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(body) {
    setBusy(true);
    setError('');
    try {
      onSaved(await customerService.setReward(body));
    } catch (err) {
      setError(apiMessage(err, 'Could not save. Check the internet and try again.'));
    } finally {
      setBusy(false);
    }
  }
  const same = reward && Number(every) === reward.every && Number(amount) === reward.amount;
  return (
    <Card>
      <form onSubmit={(e) => { e.preventDefault(); save({ every: Number(every), amount: Number(amount) }); }}>
        <div style={{ fontWeight: 700, color: C.ink }}>Visit reward</div>
        <div role="status" style={{ ...quiet, margin: '4px 0 12px' }}>{reward ? `On: ${formatCurrency(reward.amount)} off on every ${nth(reward.every)} visit. The cashier sees it in Payments.` : 'Off. Give money off when a customer keeps coming back.'}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', columnGap: 12 }}>
          <Field label="Every how many visits" inputMode="numeric" maxLength={2} value={every} onChange={(e) => setEvery(e.target.value.replace(/\D/g, ''))} />
          <Field label="Money off (₹)" inputMode="numeric" maxLength={5} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
        </div>
        <ErrorText>{error}</ErrorText>
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn kind="primary" type="submit" disabled={busy || same || !every || !amount} style={{ minHeight: 44 }}>{reward ? 'Save' : 'Turn on'}</Btn>
          {reward && <Btn disabled={busy} onClick={() => save({ every: 0 })} style={{ minHeight: 44 }}>Turn off</Btn>}
        </div>
      </form>
    </Card>
  );
}
