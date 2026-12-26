import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export function ProtectedRoute({ roles, bills, redirectTo, children }) {
  const { user, loading } = useAuth();

  if (loading) return null;

  // bills: a chef only when the admin allows it (chefBills in My restaurant)
  if (!user || (roles && !roles.includes(user.role)) || (bills && user.role === 'chef' && !user.restaurant?.chefBills)) {
    return <Navigate to={redirectTo} replace />;
  }

  return children;
}
