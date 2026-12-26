import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { homeFor } from '../utils/roles';

// Any address that does not exist, the old ones (/admin, /chef, /super) too: the same answer for all, so trying
// addresses tells a stranger nothing. Signed-in staff land on their own first page.
export function Elsewhere() {
  const { user, loading } = useAuth();
  const { search } = useLocation(); // ?email= of a shared login link
  if (loading) return null;
  return <Navigate to={user ? homeFor(user.role) : `/login${search}`} replace />;
}
