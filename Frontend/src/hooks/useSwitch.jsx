import { useEffect, useState } from 'react';
import { Problem } from '../components/Problem';
import { useAction } from './useAction';

// An on/off setting saved on the server. It moves only after the server saved it.
// on is null until it has loaded. A 403 means this person may not see it, so it stays hidden.
export function useSwitch(read, save, name) {
  const [on, setOn] = useState(null);
  const [failed, setFailed] = useState(false);
  const { run, busy, problem } = useAction();

  function load() {
    setFailed(false);
    read().then(setOn).catch((err) => setFailed(err.response?.status !== 403));
  }
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    on,
    busy: busy(),
    flip: () => run(async () => setOn(await save(!on)), `Could not change ${name}.`),
    problem: failed ? <Problem onRetry={load}>Could not load {name}. Check the internet and try again.</Problem> : problem,
  };
}
