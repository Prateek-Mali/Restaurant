import { formatCurrency } from './formatCurrency';

// "Bill 0012, ₹200": what a guest shows when someone asks if they paid.
export const receiptText = ({ billNo, payable }) => `Bill ${String(billNo).padStart(4, '0')}, ${formatCurrency(payable)}`;
