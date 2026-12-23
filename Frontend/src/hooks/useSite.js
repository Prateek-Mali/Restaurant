import { useEffect, useState } from 'react';
import menuService from '../services/menuService';
import reservationService from '../services/reservationService';
import { wrongLink } from '../utils/apiMessage';

// What the public home and menu pages show: { info, sections, dishes }.
// While loading data is null; problem is '' or 'missing' (wrong link or closed restaurant) or 'failed'.
export function useSite(restaurantId) {
  const [data, setData] = useState(null);
  const [problem, setProblem] = useState('');
  function load() {
    setData(null);
    setProblem('');
    Promise.all([reservationService.publicInfo(restaurantId), menuService.getPublicMenu(restaurantId)])
      .then(([info, menu]) => setData({ info, ...menu }))
      .catch((err) => setProblem(wrongLink(err) ? 'missing' : 'failed'));
  }
  useEffect(load, [restaurantId]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, problem, load };
}
