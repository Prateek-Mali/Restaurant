import { useEffect, useState } from 'react';
import superService from '../../services/superService';
import { C, Card, PageTitle } from './ui';
import { Problem } from '../../components/Problem';
import { apiMessage } from '../../utils/apiMessage';

export function Errors() {
  const [errors, setErrors] = useState(null);
  const [loadError, setLoadError] = useState('');

  function load() {
    setLoadError('');
    superService
      .listErrors()
      .then(setErrors)
      .catch((err) => setLoadError(apiMessage(err, 'Could not load the errors. Check the internet and try again.')));
  }
  useEffect(load, []);

  return (
    <div>
      <PageTitle title="Errors" subtitle="Server errors from every restaurant, newest first. Kept for 30 days." />
      {loadError ? (
        <Problem onRetry={load}>{loadError}</Problem>
      ) : (
        <Card>{errors ? <ErrorList errors={errors} showRestaurant /> : <div style={{ color: C.muted, fontSize: 'var(--fs-14, 14px)' }}>Loading…</div>}</Card>
      )}
    </div>
  );
}

// Shared with the restaurant page. Click a row to see the technical details.
export function ErrorList({ errors, showRestaurant }) {
  const [open, setOpen] = useState(null);
  if (errors.length === 0) return <div style={{ color: C.good, fontSize: 'var(--fs-14, 14px)', fontWeight: 600 }}>No errors. All good.</div>;

  return errors.map((e) => (
    <div key={e._id} onClick={() => setOpen(open === e._id ? null : e._id)} style={{ padding: '10px 0', borderTop: `1px solid ${C.line}`, cursor: 'pointer' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 'var(--fs-12, 12px)', color: C.muted, minWidth: 130 }}>{new Date(e.createdAt).toLocaleString('en-IN')}</span>
        {showRestaurant && <span style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 700, color: C.ink }}>{e.restaurant?.name || 'Platform'}</span>}
        <span style={{ fontSize: 'var(--fs-13-5, 13.5px)', color: C.accentInk, fontWeight: 600, flex: 1, minWidth: 200 }}>{e.message}</span>
      </div>
      <div style={{ fontSize: 'var(--fs-12, 12px)', color: C.muted, marginTop: 2 }}>
        {e.source === 'process' ? 'Background crash' : `${e.method} ${e.path} · ${e.statusCode}`}
      </div>
      {open === e._id && e.stack && (
        <pre style={{ fontSize: 'var(--fs-11-5, 11.5px)', background: 'var(--soft, #F5F5F5)', padding: 12, borderRadius: 8, overflowX: 'auto', marginTop: 8, color: C.body }}>{e.stack}</pre>
      )}
    </div>
  ));
}
