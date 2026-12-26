import { useEffect, useRef, useState } from 'react';

// The same shape with n points, so 7 days can turn into 30 without a jump.
const fit = (list, n) => (list.length === n ? list : Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / Math.max(1, n - 1))] ?? 0));

// Numbers that move to their new values in half a second (they start from 0). Graphs give it heights from 0 to 1.
// Off, or when the device asks for less motion: the values as they are.
export function useSmooth(values, on = true, ms = 500) {
  const [now, setNow] = useState(() => (on ? values.map(() => 0) : values));
  const last = useRef(now);
  const key = values.join();
  useEffect(() => {
    const show = (v) => { last.current = v; setNow(v); };
    if (!on || document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return show(values);
    const from = fit(last.current, values.length);
    let start;
    let id = requestAnimationFrame(function step(t) {
      start ??= t;
      const k = Math.min(1, (t - start) / ms);
      const eased = 1 - (1 - k) ** 3;
      show(k < 1 ? values.map((v, i) => from[i] + (v - from[i]) * eased) : values);
      if (k < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [key, on, ms]);
  return fit(now, values.length);
}
