import { Navigate, Outlet, Route, Routes, useParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useIsNew } from '../hooks/useLook';
import { ProtectedRoute } from '../components/layout/ProtectedRoute';
import { AdminLayout } from '../components/layout/AdminSidebar';
import { ChefLayout } from '../components/layout/ChefLayout';
import { ChefLogin } from '../pages/chef/ChefLogin';
import { KitchenDashboard } from '../pages/chef/KitchenDashboard';
import { Payments } from '../pages/chef/Payments';
import { TakeOrder } from '../pages/chef/TakeOrder';
import { OrderPad } from '../pages/chef/OrderPad';
import { QuickBill } from '../pages/chef/QuickBill';
import { Printer } from '../pages/chef/Printer';
import { Bookings } from '../pages/chef/Bookings';
import { TokenScreen } from '../pages/chef/TokenScreen';
import { BookTable } from '../pages/customer/BookTable';
import { Collect } from '../pages/customer/Collect';
import { CollectPage } from '../pages/chef/CollectPage';
import { Booking } from '../pages/customer/Booking';
import { Home as SiteHome } from '../pages/site/Home';
import { Pickup } from '../pages/customer/Pickup';
import { CartProvider } from '../context/CartContext';
import { Orders } from '../pages/site/Orders';
import { ResetPassword } from '../pages/chef/ResetPassword';
import { Dashboard } from '../pages/admin/Dashboard';
import { ManageMenu } from '../pages/admin/ManageMenu';
import { ManageTables } from '../pages/admin/ManageTables';
import { Bills } from '../pages/admin/Bills';
import { CloseDay } from '../pages/admin/CloseDay';
import { Customers } from '../pages/admin/Customers';
import { Expenses } from '../pages/admin/Expenses';
import { FloorPlan } from '../pages/admin/FloorPlan';
import { ManageStaff } from '../pages/admin/ManageStaff';
import { Reports } from '../pages/admin/Reports';
import { Activity } from '../pages/admin/Activity';
import { Outlets } from '../pages/admin/Outlets';
import { Details } from '../pages/admin/Details';
import { Ingredients } from '../pages/admin/Ingredients';
import { Menu } from '../pages/customer/Menu';
import { Cart } from '../pages/customer/Cart';
import { OrderStatus } from '../pages/customer/OrderStatus';
import { Bill } from '../pages/customer/Bill';
import { SuperLayout } from '../components/layout/SuperLayout';
import { Restaurants } from '../pages/super/Restaurants';
import { RestaurantDetail } from '../pages/super/RestaurantDetail';
import { Errors } from '../pages/super/Errors';
import { Earnings } from '../pages/super/Earnings';
import { Settings } from '../pages/super/Settings';
import { Account } from '../pages/super/Account';

// A table's link opened by signed-in staff (scanned QR, old tab, bookmark) goes to their order
// screen, not the customer menu. Classic, and roles that cannot take orders, keep the menu.
function StaffToPad({ children }) {
  const { tableId } = useParams();
  const { user, loading } = useAuth();
  const isNew = useIsNew();
  if (loading) return null;
  if (isNew && ['admin', 'waiter', 'cashier'].includes(user?.role)) return <Navigate to={`${user.role === 'admin' ? '/admin/floor' : '/chef/tables'}/${tableId}`} replace />;
  return children;
}

// Ordering from outside has its own cart: a table's cart must not end up in it.
function Outside() {
  const { restaurantId: id } = useParams();
  return <CartProvider key={id} saveAs={`siteCart:${id}`}><Outlet /></CartProvider>;
}

// The main link opens TMC's website. Vercel sends "/" there itself (vercel.json): change the id in both.
const Website = () => <Navigate to="/r/6b28cbad8bca37e7a3de5642" replace />;

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Website />} />

      <Route path="/chef/login" element={<ChefLogin />} />
      <Route path="/forgot-password" element={<ResetPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route
        path="/chef"
        element={
          <ProtectedRoute roles={['chef', 'admin', 'waiter', 'cashier']} redirectTo="/chef/login">
            <ChefLayout />
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={
            <ProtectedRoute roles={['chef', 'admin', 'waiter']} redirectTo="/chef/payments">
              <KitchenDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="payments"
          element={
            <ProtectedRoute roles={['chef', 'admin', 'cashier', 'waiter']} redirectTo="/chef">
              <Payments />
            </ProtectedRoute>
          }
        />
        <Route
          path="quick-bill"
          element={
            <ProtectedRoute roles={['chef', 'admin', 'cashier']} redirectTo="/chef">
              <QuickBill />
            </ProtectedRoute>
          }
        />
        <Route
          path="printer"
          element={
            <ProtectedRoute roles={['chef', 'admin', 'cashier']} redirectTo="/chef">
              <Printer />
            </ProtectedRoute>
          }
        />
        <Route path="collect" element={<CollectPage />} />
        <Route
          path="bookings"
          element={
            <ProtectedRoute roles={['admin', 'waiter', 'cashier']} redirectTo="/chef">
              <Bookings />
            </ProtectedRoute>
          }
        />
        <Route
          path="tables"
          element={
            <ProtectedRoute roles={['admin', 'waiter', 'cashier']} redirectTo="/chef">
              <TakeOrder />
            </ProtectedRoute>
          }
        />
        <Route
          path="tables/:tableId"
          element={
            <ProtectedRoute roles={['admin', 'waiter', 'cashier']} redirectTo="/chef">
              <OrderPad />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Full-screen pickup board for a TV, no menu bar. */}
      <Route
        path="/tokens"
        element={
          <ProtectedRoute roles={['admin', 'chef', 'cashier']} redirectTo="/chef/login">
            <TokenScreen />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={['admin']} redirectTo="/chef/login">
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="menu" element={<ManageMenu />} />
        <Route path="tables" element={<ManageTables />} />
        <Route path="floor-plan" element={<FloorPlan />} />
        <Route path="bookings" element={<Bookings />} />
        <Route path="floor" element={<TakeOrder />} />
        <Route path="floor/:tableId" element={<OrderPad />} />
        <Route path="quick-bill" element={<QuickBill />} />
        <Route path="staff" element={<ManageStaff />} />
        <Route path="bills" element={<Bills />} />
        <Route path="close-day" element={<CloseDay />} />
        <Route path="collect" element={<CollectPage />} />
        <Route path="customers" element={<Customers />} />
        <Route path="printer" element={<Printer />} />
        <Route path="expenses" element={<Expenses />} />
        <Route path="reports" element={<Reports />} />
        <Route path="activity" element={<Activity />} />
        <Route path="outlets" element={<Outlets />} />
        <Route path="ingredients" element={<Ingredients />} />
        <Route path="details" element={<Details />} />
        <Route path="account" element={<Account />} />
      </Route>

      <Route
        path="/super"
        element={
          <ProtectedRoute roles={['superadmin']} redirectTo="/chef/login">
            <SuperLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Restaurants />} />
        <Route path="restaurants/:id" element={<RestaurantDetail />} />
        <Route path="earnings" element={<Earnings />} />
        <Route path="errors" element={<Errors />} />
        <Route path="settings" element={<Settings />} />
        <Route path="account" element={<Account />} />
      </Route>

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

      <Route path="*" element={<Navigate to="/chef/login" replace />} />
    </Routes>
  );
}
