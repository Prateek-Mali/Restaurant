import { Route, Routes } from 'react-router-dom';
import { Elsewhere } from './Elsewhere';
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
import { CollectPage } from '../pages/chef/CollectPage';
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
import { Attendance } from '../pages/admin/Attendance';
import { WaitingList } from '../components/chef/WaitingList';
import { Activity } from '../pages/admin/Activity';
import { Outlets } from '../pages/admin/Outlets';
import { Details } from '../pages/admin/Details';
import { Ingredients } from '../pages/admin/Ingredients';
import { SuperLayout } from '../components/layout/SuperLayout';
import { Restaurants } from '../pages/super/Restaurants';
import { RestaurantDetail } from '../pages/super/RestaurantDetail';
import { Errors } from '../pages/super/Errors';
import { Earnings } from '../pages/super/Earnings';
import { Settings } from '../pages/super/Settings';
import { Account } from '../pages/super/Account';

// Login, kitchen, admin and super admin. A new staff address also goes into STAFF in AppRoutes.jsx.
// The staff addresses have plain names on purpose: /oracle = super admin, /sonnet = admin, /haiku = kitchen and staff.
// Only the names are hidden. What protects them is the login and the role check on the server.
export default function StaffRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<ChefLogin />} />
      <Route path="/forgot-password" element={<ResetPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route
        path="/haiku"
        element={
          <ProtectedRoute roles={['chef', 'admin', 'waiter', 'cashier']} redirectTo="/login">
            <ChefLayout />
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={
            <ProtectedRoute roles={['chef', 'admin', 'waiter']} redirectTo="/haiku/payments">
              <KitchenDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="payments"
          element={
            <ProtectedRoute bills roles={['chef', 'admin', 'cashier', 'waiter']} redirectTo="/haiku">
              <Payments />
            </ProtectedRoute>
          }
        />
        <Route
          path="quick-bill"
          element={
            <ProtectedRoute bills roles={['chef', 'admin', 'cashier']} redirectTo="/haiku">
              <QuickBill />
            </ProtectedRoute>
          }
        />
        <Route
          path="printer"
          element={
            <ProtectedRoute roles={['chef', 'admin', 'cashier']} redirectTo="/haiku">
              <Printer />
            </ProtectedRoute>
          }
        />
        <Route path="collect" element={<CollectPage />} />
        <Route
          path="bookings"
          element={
            <ProtectedRoute roles={['admin', 'waiter', 'cashier']} redirectTo="/haiku">
              <WaitingList />
              <Bookings />
            </ProtectedRoute>
          }
        />
        <Route
          path="tables"
          element={
            <ProtectedRoute roles={['admin', 'waiter', 'cashier']} redirectTo="/haiku">
              <TakeOrder />
            </ProtectedRoute>
          }
        />
        <Route
          path="tables/:tableId"
          element={
            <ProtectedRoute roles={['admin', 'waiter', 'cashier']} redirectTo="/haiku">
              <OrderPad />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Full-screen pickup board for a TV, no menu bar. */}
      <Route
        path="/tokens"
        element={
          <ProtectedRoute roles={['admin', 'chef', 'cashier']} redirectTo="/login">
            <TokenScreen />
          </ProtectedRoute>
        }
      />

      <Route
        path="/sonnet"
        element={
          <ProtectedRoute roles={['admin']} redirectTo="/login">
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="menu" element={<ManageMenu />} />
        <Route path="tables" element={<ManageTables />} />
        <Route path="floor-plan" element={<FloorPlan />} />
        <Route path="bookings" element={<><WaitingList /><Bookings /></>} />
        <Route path="floor" element={<TakeOrder />} />
        <Route path="floor/:tableId" element={<OrderPad />} />
        <Route path="quick-bill" element={<QuickBill />} />
        <Route path="staff" element={<ManageStaff />} />
        <Route path="attendance" element={<Attendance />} />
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
        path="/oracle"
        element={
          <ProtectedRoute roles={['superadmin']} redirectTo="/login">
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

      <Route path="*" element={<Elsewhere />} />
    </Routes>
  );
}

