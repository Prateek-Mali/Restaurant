import { useEffect, useState } from 'react';
import restaurantService from '../../services/restaurantService';

// Tells the owner a few days before the plan ends (days set by the super admin).
export function PlanNotice() {
  const [r, setR] = useState(null);
  useEffect(() => {
    restaurantService.getMine().then(setR).catch(() => {}); // only a reminder: the page works without it
  }, []);
  if (!r?.remind) return null;
  const when = r.daysLeft <= 0 ? 'today' : r.daysLeft === 1 ? 'tomorrow' : `in ${r.daysLeft} days`;
  const support = [r.supportPhone, r.supportEmail].filter(Boolean).join(' or ');
  return (
    <div role="status" style={{ marginBottom: 18, padding: '12px 16px', borderRadius: 12, background: '#FFF4D6', color: '#6B4700', border: '1px solid #E9C43A', fontWeight: 600 }}>
      Your plan ends {when}. After that, staff can't sign in and customers can't order. {support ? `To renew: ${support}` : 'Please renew it in time.'}
    </div>
  );
}
