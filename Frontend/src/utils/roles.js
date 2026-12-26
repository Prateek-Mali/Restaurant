// Restaurant login roles, in the order the role pickers show them.
// Permissions are enforced by the API (backend/src/routes); this is just display.
export const STAFF_ROLES = [
  { value: 'chef', label: 'Chef', hint: 'Kitchen screen. Payments only if you allow it in My restaurant' },
  { value: 'waiter', label: 'Waiter', hint: 'Confirms QR orders, serves, takes payments' },
  { value: 'cashier', label: 'Cashier / Reception', hint: 'Settles bills' },
  { value: 'admin', label: 'Admin', hint: 'Everything in their restaurant' },
];

export const roleLabel = (role) => STAFF_ROLES.find((r) => r.value === role)?.label || role;

// Where each role lands after signing in.
export const homeFor = (role) => ({ superadmin: '/oracle', admin: '/sonnet', cashier: '/haiku/payments' })[role] || '/haiku';
