import { useLocation, useNavigate } from 'react-router-dom';
import { Segments } from '../tmc/Admin';

// On top of screens of the admin that belong together, so they work as one page with one row in the side menu.
// Each side keeps its own address, so a refresh, the back button and old links open the right one.
function PageSwitch({ label, options, style }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const here = pathname + search;
  return (
    <div role="group" aria-label={label} style={{ maxWidth: 520, ...style }}>
      <Segments value={here} onChange={(to) => to !== here && navigate(to)} options={options} />
    </div>
  );
}

export const TablesSwitch = (props) => <PageSwitch {...props} label="Live tables, floor plan, or QR and settings" options={[['/sonnet/floor', 'Live'], ['/sonnet/floor-plan', 'Floor plan'], ['/sonnet/tables', 'QR & settings']]} />;
export const BillsSwitch = (props) => <PageSwitch {...props} label="Quick bill, all bills or day book" options={[['/sonnet/quick-bill', 'Quick bill'], ['/sonnet/bills', 'All bills'], ['/sonnet/bills?view=days', 'Day book']]} />;
