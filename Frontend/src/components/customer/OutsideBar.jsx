import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import collectService from '../../services/collectService';
import { DONE, myOrders, STEP } from '../../utils/myOrders';
import { usePlace } from '../../utils/outside';
import { D, bare } from '../tmc/Customer';

const pill = { ...bare, display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 16px', borderRadius: 99, background: D.soft, color: D.ink, fontSize: 16, fontWeight: 600, textDecoration: 'none' };

// Under the menu's header when ordering from outside, where a table has "Call waiter": the website, the customer's orders
// and the restaurant's phone. Above them the order that is still running, if there is one.
export function OutsideBar({ phone }) {
  const { restaurantId, site } = usePlace();
  const navigate = useNavigate();
  const codes = myOrders(restaurantId);
  const [running, setRunning] = useState(null);
  useEffect(() => {
    if (codes[0]) collectService.getMine(codes[0]).then(({ order, pay }) => setRunning(DONE.includes(order.status) || (order.status === 'unpaid' && !pay) ? null : order.status)).catch(() => {});
  }, [codes[0]]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {running && (
        <button type="button" onClick={() => navigate(`/collect/${codes[0]}`)} style={{ ...bare, display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 48, padding: '0 18px', background: 'var(--accent, #DC2626)', color: '#FFFFFF', fontSize: 16, fontWeight: 600, textAlign: 'left' }}>
          <span style={{ flex: 1 }}>{STEP[running][0]}</span><span>See order</span>
        </button>
      )}
      <nav aria-label="Restaurant" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '8px 18px 2px' }}>
        <button type="button" style={pill} onClick={() => navigate(site)}>Home</button>
        {codes.length > 0 && <button type="button" style={pill} onClick={() => navigate(`${site}/orders`)}>Your orders</button>}
        {phone && <a style={pill} href={`tel:${phone}`}>Call restaurant</a>}
      </nav>
    </>
  );
}
