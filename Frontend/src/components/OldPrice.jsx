import { lowest } from '../utils/happyHour';
import { formatCurrency } from '../utils/formatCurrency';

// The normal price, crossed out, next to a happy hour or combo price.
export const OldPrice = ({ item }) =>
  item.oldPrice > lowest(item) ? <s aria-label={`Normal price ${formatCurrency(item.oldPrice)}`} style={{ fontWeight: 500, fontSize: '0.88em', color: 'var(--muted, #57534E)', marginLeft: 6 }}>{formatCurrency(item.oldPrice)}</s> : null;
