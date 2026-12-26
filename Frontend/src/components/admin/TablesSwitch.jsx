import { useLocation, useNavigate } from 'react-router-dom';
import { Segments } from '../tmc/Admin';

// On top of both table screens of the admin, so they work as one page: the live tables, and their QR codes and settings.
// Each side keeps its own address, so a refresh, the back button and old links open the right one.
export function TablesSwitch({ style }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <div role="group" aria-label="Live tables or QR and settings" style={{ maxWidth: 520, ...style }}>
      <Segments value={pathname} onChange={(to) => to !== pathname && navigate(to)} options={[['/sonnet/floor', 'Live tables', 'table'], ['/sonnet/tables', 'QR & settings', 'qr-code']]} />
    </div>
  );
}
