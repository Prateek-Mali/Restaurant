import { useRef, useState } from 'react';
import { Problem } from '../components/Problem';
import { say } from '../utils/say';
import { apiMessage } from '../utils/apiMessage';

// For buttons that save something: run(action, message if it fails, key, what to say when it worked).
// The same key can't run twice at once, so a double tap saves once; other rows of a list still can (key = the row's id).
// Put {problem} on the page to show the failure. run gives back true when it worked.
export function useAction() {
  const running = useRef(new Set());
  const [, redraw] = useState(0);
  const [error, setError] = useState('');

  async function run(action, failed, key = '', done = '') {
    if (running.current.has(key)) return false;
    running.current.add(key);
    redraw((n) => n + 1);
    setError('');
    try {
      await action();
      if (done) say(done);
      return true;
    } catch (err) {
      setError(apiMessage(err, `${failed} Check the internet and try again.`));
      return false;
    } finally {
      running.current.delete(key);
      redraw((n) => n + 1);
    }
  }

  return { run, busy: (key = '') => running.current.has(key), problem: error && <Problem onClose={() => setError('')}>{error}</Problem> };
}
