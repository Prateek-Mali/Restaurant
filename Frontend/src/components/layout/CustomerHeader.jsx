import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';

export function CustomerHeader({ tableNumber, restaurantName, title, onBack }) {
  return (
    <div style={{ padding: '24px 20px 12px', boxSizing: 'border-box', background: '#FAF6F0', flexShrink: 0 }}>
      <StaffBackLink />
      {onBack ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div onClick={onBack} style={{ fontSize: 20, fontWeight: 700, color: '#2B2420', cursor: 'pointer' }}>
            ←
          </div>
          <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 19, color: '#2B2420' }}>{title}</div>
        </div>
      ) : (
        <>
          <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 22, color: '#2B2420', letterSpacing: -0.3 }}>
            {restaurantName || 'Menu'}
          </div>
          {tableNumber && (
            <div
              style={{
                display: 'inline-block',
                marginTop: 6,
                padding: '4px 10px',
                borderRadius: 999,
                background: '#FCE3D6',
                color: '#C24A26',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              Table {tableNumber}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Shown only to a signed-in waiter/admin ordering for a table. Empties the cart
// on the way out so one table's items never carry over to the next.
export function StaffBackLink() {
  const { user } = useAuth();
  const { clearCart } = useCart();
  const navigate = useNavigate();
  if (!['waiter', 'admin'].includes(user?.role)) return null;

  return (
    <div
      onClick={() => {
        clearCart();
        navigate('/chef/tables');
      }}
      style={{ fontSize: 12.5, fontWeight: 700, color: '#C24A26', cursor: 'pointer', marginBottom: 10 }}
    >
      ← All tables (ordering as {user.name})
    </div>
  );
}
