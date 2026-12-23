import { useAuth } from '../../hooks/useAuth';
import reportService from '../../services/reportService';
import { waitingOrders } from '../../utils/offlineOrders';
import { Earnings } from '../super/Earnings';
import { apiMessage } from '../super/ui';

// An owner's restaurants side by side, and a button to open the admin of another one.
export function Outlets() {
  const { user, openOutlet } = useAuth();

  async function open(outlet) {
    if (waitingOrders(user.restaurant.id).length) return window.alert(`Some orders of ${user.restaurant.name} are not in the kitchen yet. Send or remove them first.`);
    // Bills made offline here upload only while this outlet is open.
    const waiting = JSON.parse(localStorage.getItem(`qbQueue:${user.restaurant.id}`) || '[]').length;
    if (waiting && !window.confirm(`${waiting} offline ${waiting === 1 ? 'bill has' : 'bills have'} not uploaded yet. ${waiting === 1 ? 'It stays' : 'They stay'} on this device and upload when you open Quick bill in ${user.restaurant.name} again. Open ${outlet.name} now?`)) return;
    try {
      await openOutlet(outlet.id);
    } catch (err) {
      window.alert(apiMessage(err, 'Could not open this outlet. Please try again.'));
    }
  }

  return <Earnings mine={{ load: reportService.getOutlets, current: user.restaurant.id, onOpen: open }} />;
}
