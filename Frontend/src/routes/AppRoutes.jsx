import { Suspense, lazy } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { Elsewhere } from './Elsewhere';
import { useIsNew } from '../hooks/useLook';
import { BookTable } from '../pages/customer/BookTable';
import { Collect } from '../pages/customer/Collect';
import { Booking } from '../pages/customer/Booking';
import { Home as SiteHome } from '../pages/site/Home';
import { Pickup } from '../pages/customer/Pickup';
import { CartProvider } from '../context/CartContext';
import { Orders } from '../pages/site/Orders';
import { Menu } from '../pages/customer/Menu';
import { Cart } from '../pages/customer/Cart';
import { OrderStatus } from '../pages/customer/OrderStatus';
import { Bill } from '../pages/customer/Bill';

// A table's link opened by signed-in staff (scanned QR, old tab, bookmark) goes to their order
// screen, not the customer menu. Classic, and roles that cannot take orders, keep the menu.
function StaffToPad({ children }) {
  const { tableId } = useParams();
  const { user, loading } = useAuth();
  const isNew = useIsNew();
  if (loading) return null;
  if (isNew && ['admin', 'waiter', 'cashier'].includes(user?.role)) return <Navigate to={`${user.role === 'admin' ? '/sonnet/floor' : '/haiku/tables'}/${tableId}`} replace />;
  return children;
}

// Ordering from outside has its own cart: a table's cart must not end up in it.
function Outside() {
  const { restaurantId: id } = useParams();
  return <CartProvider key={id} saveAs={`siteCart:${id}`}><Outlet /></CartProvider>;
}

// The main link opens TMC's website. Vercel sends "/" there itself (vercel.json): change the id in both.
const Website = () => <Navigate to="/r/6b28cbad8bca37e7a3de5642" replace />;

// Everything for staff is one file of its own (StaffRoutes.jsx), so a customer's phone never downloads it. A phone that is
// signed in gets it at once, whatever page it opens: then the staff pages also open without internet.
const loadStaff = () => import('./StaffRoutes');
const StaffRoutes = lazy(loadStaff);
if (localStorage.getItem('token')) loadStaff().catch(() => {});
const STAFF = /^\/(login|forgot-password|reset-password|haiku|tokens|sonnet|oracle)(\/|$)/i;

export function AppRoutes() {
  const { pathname } = useLocation();
  if (STAFF.test(pathname)) return <Suspense fallback={<p role="status" style={{ margin: 0, padding: 32, textAlign: 'center', fontSize: 18 }}>Loading…</p>}><StaffRoutes /></Suspense>;
  return (
    <Routes>
      <Route path="/" element={<Website />} />

      <Route path="/menu/:tableId" element={<StaffToPad><Menu /></StaffToPad>} />
      <Route path="/book/:restaurantId" element={<BookTable />} />
      <Route path="/r/:restaurantId" element={<SiteHome />} />
      <Route element={<Outside />}>
        <Route path="/r/:restaurantId/menu" element={<Menu />} />
        <Route path="/r/:restaurantId/cart" element={<Cart />} />
        <Route path="/r/:restaurantId/pickup" element={<Pickup />} />
      </Route>
      <Route path="/r/:restaurantId/orders" element={<Orders />} />
      <Route path="/booking/:code" element={<Booking />} />
      <Route path="/collect/:code" element={<Collect />} />
      <Route path="/menu/:tableId/cart" element={<StaffToPad><Cart /></StaffToPad>} />
      <Route path="/menu/:tableId/status" element={<OrderStatus />} />
      <Route path="/menu/:tableId/bill" element={<Bill />} />

      <Route path="*" element={<Elsewhere />} />
    </Routes>
  );
}
