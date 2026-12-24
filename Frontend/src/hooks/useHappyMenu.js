import { useEffect, useMemo, useState } from 'react';
import { isOn, withHappy } from '../utils/happyHour';

// The menu at the prices of this moment: changes by itself when happy hour starts or ends.
export function useHappyMenu(items) {
  const rule = items?.find((i) => i.happy)?.happy;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!rule) return undefined;
    const timer = setInterval(() => tick((n) => n + 1), 10000);
    return () => clearInterval(timer);
  }, [rule]);
  const on = Boolean(rule && isOn(rule));
  return useMemo(() => withHappy(items), [items, on]); // eslint-disable-line react-hooks/exhaustive-deps
}
