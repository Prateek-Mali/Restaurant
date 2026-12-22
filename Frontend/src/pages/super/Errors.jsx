import { useEffect, useState } from 'react';
import superService from '../../services/superService';
import { C, Card, PageTitle, apiMessage, ErrorText } from './ui';

export function Errors() {
  const [errors, setErrors] = useState(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    superService
      .listErrors()
      .then(setErrors)
      .catch((err) => setLoadError(apiMessage(err, 'Could not load errors')));
  }, []);

  return (
    <div>
      <PageTitle title="Errors" subtitle="Server errors from every restaurant, newest first. Kept for 30 days." />
      <ErrorText>{loadError}</ErrorText>
      <Card>{errors ? <ErrorList errors={errors} showRestaurant /> : <div style={{ color: C.muted, fontSize: 14 }}>Loading…</div>}</Card>
    </div>
  );
}

// Shared with the restaurant page. Click a row to see the technical details.
export function ErrorList({ errors, showRestaurant }) {
  const [open, setOpen] = useState(null);
  if (errors.length === 0) return <div style={{ color: C.good, fontSize: 14, fontWeight: 600 }}>No errors. All good.</div>;

  return errors.map((e) => (
    <div key={e._id} onClick={() => setOpen(open === e._id ? null : e._id)} style={{ padding: '10px 0', borderTop: `1px solid ${C.line}`, cursor: 'pointer' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, color: C.muted, minWidth: 130 }}>{new Date(e.createdAt).toLocaleString('en-IN')}</span>
        {showRestaurant && <span style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{e.restaurant?.name || 'Platform'}</span>}
        <span style={{ fontSize: 13.5, color: C.accentInk, fontWeight: 600, flex: 1, minWidth: 200 }}>{e.message}</span>
      </div>
      <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
        {e.source === 'process' ? 'Background crash' : `${e.method} ${e.path} · ${e.statusCode}`}
      </div>
      {open === e._id && e.stack && (
        <pre style={{ fontSize: 11.5, background: 'var(--soft, #F5F5F5)', padding: 12, borderRadius: 8, overflowX: 'auto', marginTop: 8, color: C.body }}>{e.stack}</pre>
      )}
    </div>
  ));
}
