// The 70 icons of the TMC design: 24 grid, 1.9 line, round ends. Drawn from fixed text below.
export const ICONS = {
  'kitchen': "<path d=\"M5 11h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3ZM3 13h2M19 13h2M9 8c-1-1.500 1-2 0-4M13 8c-1-1.500 1-2 0-4\"></path>", // Kitchen
  'tandoor': "<path d=\"M7 4h10c4 6 4 12 1 17H6C3 16 3 10 7 4ZM8 4c0 2 8 2 8 0M9 17c0-3 3-3 3-6 2 2 3 4 3 6\"></path>", // Tandoor
  'bar': "<path d=\"M6 8h12l-1.500 13h-9ZM12 8l2-5h3M6.800 13h10.400\"></path>", // Bar, drinks
  'hot': "<path d=\"M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-2.500 1.200-4 2.500-5.500.3 1.500 1 2.500 2 3C10 8 10.500 5 12 2Z\"></path>", // Hot
  'food-ready': "<path d=\"M3 17a9 9 0 0 1 18 0ZM2 20h20M12 8V6\"></path><circle cx=\"12\" cy=\"5\" r=\"1\"></circle>", // Food ready
  'eating': "<path d=\"M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 1-4 5-4 10h4\"></path>", // Eating
  'table': "<ellipse cx=\"12\" cy=\"8\" rx=\"9\" ry=\"3.5\"></ellipse><path d=\"M12 11.5V20M8 20h8\"></path>", // Table
  'call-waiter': "<path d=\"M6 17v-6a6 6 0 0 1 12 0v6l2 2H4ZM10 21.500h4M12 5V3M2.500 9a8 8 0 0 1 2-4M21.500 9a8 8 0 0 0-2-4\"></path>", // Call waiter
  'water': "<path d=\"M6 4h12l-1.500 17h-9ZM6.700 11c2-1.500 3.500 1.500 5.300 0s3.500 1 5.200 0\"></path>", // Water
  'bill': "<path d=\"M6 3h12v18l-2-1.500L14 21l-2-1.500L10 21l-2-1.500L6 21ZM9 8h6M9 12h6\"></path>", // Bill
  'help': "<path d=\"M8 13V6a1.500 1.500 0 0 1 3 0v5V4a1.500 1.500 0 0 1 3 0v7-5a1.500 1.500 0 0 1 3 0v8a7 7 0 0 1-7 7c-3 0-4-2-6-6a1.500 1.500 0 0 1 2.500-1.500Z\"></path>", // Help
  'cart': "<path d=\"M5 8h14l-1.200 12H6.200ZM9 10V7a3 3 0 0 1 6 0v3\"></path>", // Cart, takeaway
  'note': "<path d=\"M4 4h16v12l-4 4H4ZM16 20v-4h4M8 9h8M8 13h5\"></path>", // Note
  'extra-cheese': "<path d=\"M3 14 14 5a7 7 0 0 1 7 7v7H3ZM3 14h18\"></path><circle cx=\"9\" cy=\"17\" r=\".6\"></circle><circle cx=\"15\" cy=\"16.5\" r=\".6\"></circle>", // Extra cheese
  'extra-butter': "<path d=\"M3 11l5-4h13v8l-5 4H3ZM3 11h13v8M16 11l5-4M9 11v8\"></path>", // Extra butter
  'money': "<path d=\"M7 4h11M7 9h11M7 4h3a5 5 0 0 1 0 10H7l8 7\"></path>", // Money
  'cash': "<path d=\"M3 6h18v12H3Z\"></path><circle cx=\"12\" cy=\"12\" r=\"3\"></circle><path d=\"M6 9v6M18 9v6\"></path>", // Cash
  'upi': "<path d=\"M7 2h10v20H7ZM10 19h4M10 10l2-3 2 3M12 7v6\"></path>", // UPI
  'card': "<path d=\"M3 5h18v14H3ZM3 10h18M6 15h4\"></path>", // Card
  'udhaar': "<path d=\"M5 3h13v18H5ZM9 3v18M12 8h3M12 12h3\"></path>", // Udhaar book
  'discount': "<path d=\"m6 18 12-12\"></path><circle cx=\"7.500\" cy=\"7.500\" r=\"2.500\"></circle><circle cx=\"16.500\" cy=\"16.500\" r=\"2.500\"></circle>", // Discount
  'payments': "<path d=\"M4 7h15v13H4ZM4 7l11-4v4M19 12h-4a2 2 0 0 0 0 4h4\"></path>", // Payments
  'quick-bill': "<path d=\"M13 3 5 13h6l-1 8 9-11h-6Z\"></path>", // Quick bill
  'dashboard': "<path d=\"M4 20V10a8 8 0 0 1 16 0v10ZM9 20v-6a3 3 0 0 1 6 0v6\"></path>", // Dashboard
  'menu': "<path d=\"M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1ZM12 6v14\"></path>", // Menu
  'qr-code': "<path d=\"M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h2v2h-2ZM18 14h2M14 20h2M20 18v2h-1\"></path>", // QR code
  'booking': "<path d=\"M4 6h16v14H4ZM4 10h16M8 3v4M16 3v4\"></path>", // Booking
  'people': "<circle cx=\"9\" cy=\"8\" r=\"3.500\"></circle><path d=\"M3 20a6 6 0 0 1 12 0M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500a6 6 0 0 1 3 5.500\"></path>", // People
  'stock': "<path d=\"m12 3 8 4v10l-8 4-8-4V7ZM4 7l8 4 8-4M12 11v10\"></path>", // Stock
  'reports': "<path d=\"M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6\"></path>", // Reports
  'time': "<circle cx=\"12\" cy=\"12\" r=\"9\"></circle><path d=\"M12 7v5l3 2\"></path>", // Time
  'take-order': "<path d=\"M6 4h12v17H6ZM9 2v4M15 2v4M9 11h6M9 15h4\"></path>", // Take order
  'token-screen': "<path d=\"M3 5h18v12H3ZM8 21h8\"></path>", // Token screen
  'recipe': "<path d=\"M5 20h14l-2-9H7ZM4 7h16M12 7v4M9 16a3 3 0 0 1 6 0\"></path>", // Recipe
  'received': "<path d=\"M2 6h12v11H2ZM14 10h4l4 4v3h-8M4 17\"></path><circle cx=\"7\" cy=\"18\" r=\"2\"></circle><circle cx=\"17\" cy=\"18\" r=\"2\"></circle>", // Received
  'count-stock': "<path d=\"M6 4h12v17H6ZM9 3h6v3H9ZM9 13l2 2 4-4\"></path>", // Count stock
  'move': "<path d=\"M4 8h14l-4-4M20 16H6l4 4\"></path>", // Move, merge
  'restaurant': "<path d=\"M4 10v11h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 21v-6h4v6\"></path>", // Restaurant
  'new': "<path d=\"m12 3 2.700 5.800 6.300.8-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300 7.600 14 3 9.600l6.300-.8Z\"></path>", // New, top
  'add': "<path d=\"M12 5v14M5 12h14\"></path>", // Add
  'less': "<path d=\"M5 12h14\"></path>", // Less
  'yes': "<path d=\"m5 12.500 4.500 4.500L19 7\"></path>", // Yes, done
  'close': "<path d=\"m6 6 12 12M18 6 6 18\"></path>", // Close
  'edit': "<path d=\"m4 20 1-5L16 4l4 4L9 19ZM14 6l4 4\"></path>", // Edit
  'delete': "<path d=\"M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14\"></path>", // Delete
  'search': "<circle cx=\"11\" cy=\"11\" r=\"7\"></circle><path d=\"m16.500 16.500 4.500 4.500\"></path>", // Search
  'print': "<path d=\"M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7Z\"></path>", // Print
  'download': "<path d=\"M12 3v12M7 11l5 5 5-5M4 20h16\"></path>", // Download
  'link': "<path d=\"M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1\"></path>", // Link
  'call': "<path d=\"M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3Z\"></path>", // Call
  'whatsapp': "<path d=\"M4 20l1.500-4A8.500 8.500 0 1 1 9 19.500ZM9 11h6M9 14h3\"></path>", // WhatsApp
  'email': "<path d=\"M3 6h18v13H3ZM3 7l9 7 9-7\"></path>", // Email
  'photo': "<path d=\"M3 5h18v14H3ZM3 16l5-5 4 4 3-3 6 5\"></path><circle cx=\"16\" cy=\"9\" r=\"1.500\"></circle>", // Photo
  'show': "<path d=\"M2 12c5-8 15-8 20 0-5 8-15 8-20 0Z\"></path><circle cx=\"12\" cy=\"12\" r=\"3\"></circle>", // Show
  'next': "<path d=\"m9 5 7 7-7 7\"></path>", // Next
  'back': "<path d=\"m15 5-7 7 7 7\"></path>", // Back
  'open-list': "<path d=\"m6 9 6 6 6-6\"></path>", // Open list
  'phone-menu': "<path d=\"M4 7h16M4 12h16M4 17h16\"></path>", // Phone menu
  'problem': "<path d=\"M12 3 2 20h20ZM12 9v5M12 17v.5\"></path>", // Problem
  'offline': "<path d=\"M3 3l18 18M5 12a10 10 0 0 1 5-2.700M2 8.500A15 15 0 0 1 6 6M12 5a15 15 0 0 1 10 3.500M15 10a10 10 0 0 1 4 2M9 16a5 5 0 0 1 6 0M12 20h.1\"></path>", // Offline
  'server': "<path d=\"M4 4h16v7H4ZM4 13h16v7H4ZM8 7.500h.1M8 16.500h.1\"></path>", // Server
  'suspend': "<path d=\"M8 5v14M16 5v14\"></path>", // Suspend
  'no-show': "<circle cx=\"12\" cy=\"12\" r=\"9\"></circle><path d=\"m6 6 12 12\"></path>", // No-show
  'sound-on': "<path d=\"M4 9v6h4l5 4V5L8 9ZM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11\"></path>", // Sound on
  'password': "<path d=\"M5 11h14v10H5ZM8 11V7a4 4 0 0 1 8 0v4M12 15v2\"></path>", // Password
  'login': "<circle cx=\"8\" cy=\"15\" r=\"4\"></circle><path d=\"m11 12 9-9M16 7l3 3\"></path>", // Login
  'person': "<circle cx=\"12\" cy=\"8\" r=\"4\"></circle><path d=\"M4 21a8 8 0 0 1 16 0\"></path>", // Person
  'sign-out': "<path d=\"M10 4H5v16h5M14 8l4 4-4 4M18 12H9\"></path>", // Sign out
  'location': "<path d=\"M12 21c-4-5-7-8-7-12a7 7 0 0 1 14 0c0 4-3 7-7 12Z\"></path><circle cx=\"12\" cy=\"9\" r=\"2.500\"></circle>", // Location
  'my-spot': "<circle cx=\"12\" cy=\"12\" r=\"7\"></circle><circle cx=\"12\" cy=\"12\" r=\"2\"></circle><path d=\"M12 2v3M12 19v3M2 12h3M19 12h3\"></path>", // My spot
  'colours': "<path d=\"M12 3a9 9 0 1 0 0 18c2 0 2-1.500 1.500-2.500-.7-1.500.5-2.500 2-2.500H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10Z\"></path><circle cx=\"8\" cy=\"10\" r=\".8\"></circle><circle cx=\"12\" cy=\"7.500\" r=\".8\"></circle><circle cx=\"16\" cy=\"10\" r=\".8\"></circle>", // Colours
};

export function TmcIcon({ name, size = 20, stroke = 1.9, style }) {
  const d = ICONS[name];
  if (!d) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, ...style }} dangerouslySetInnerHTML={{ __html: d }} />
  );
}
