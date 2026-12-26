import { useLocation, useNavigate } from 'react-router-dom';
import { Segments } from '../tmc/Admin';

// The switch on top of pages that share one menu row (tabs: [address, name] on a row). Used by the admin, staff and
// owner menus. Every page keeps its own address, so a refresh, the back button and old links open the right one.
export function PageTabs({ rows, style }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const here = pathname + search;
  const row = rows.find((r) => r.tabs?.some(([to]) => to === here));
  return row ? (
    <div role="group" aria-label={`${row.label} pages`} style={{ maxWidth: 520, marginBottom: 20, fontSize: 17, ...style }}>
      <Segments pad={4} value={here} onChange={(to) => to !== here && navigate(to)} options={row.tabs.map(([to, label]) => [to, label])} />
    </div>
  ) : null;
}

// Lights the row on every one of its pages, not only the first.
export const rowActive = (row, pathname) => !!row.tabs?.some(([to]) => to === pathname);
