import { useEffect, useState } from 'react';
import shiftService from '../../services/shiftService';
import { useAction } from '../../hooks/useAction';
import { getBestLocation } from '../../utils/location';
import { clock } from '../../utils/bookingTime';
import { Btn, C } from '../../pages/super/ui';

// The phone's place if it answers quickly. Without it the work time is saved all the same.
const whereNow = () => Promise.race([getBestLocation({ goodEnough: 100, maxWait: 4000 }).catch(() => undefined), new Promise((done) => setTimeout(done, 8000))]);

// Start work / End work, on every staff screen. The admin sees the hours in Attendance.
export function WorkClock() {
  const [shift, setShift] = useState(undefined); // undefined = not known yet or turned off by the admin, null = not working
  const [sure, setSure] = useState(false);
  const { run, busy, problem } = useAction();

  useEffect(() => {
    shiftService.mine().then(setShift).catch(() => {}); // no internet: no bar, the other work goes on
  }, []);
  if (shift === undefined) return null;

  const press = async () => {
    await run(async () => setShift(await (shift ? shiftService.stop : shiftService.start)(await whereNow())), 'Could not save your work time.');
    setSure(false);
  };
  const button = { minHeight: 44, whiteSpace: 'nowrap' };
  return (
    <div className="work-clock" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '8px 16px', background: '#FFFFFF', borderBottom: `1px solid ${C.line}`, color: C.ink, fontSize: 16 }}>
      {problem}
      <span role="status" style={{ flex: '1 1 180px' }}>
        {sure ? 'End your work now?' : shift ? <>Working since <strong>{clock(shift.inAt)}</strong></> : 'Your work has not started. The admin sees the time and how far from the restaurant you are.'}
      </span>
      {sure && <Btn style={button} disabled={busy()} onClick={() => setSure(false)}>Keep working</Btn>}
      <Btn kind={shift && !sure ? 'ghost' : 'primary'} style={button} disabled={busy()} onClick={shift && !sure ? () => setSure(true) : press}>
        {busy() ? 'Saving…' : sure ? 'Yes, end work' : shift ? 'End work' : 'Start work'}
      </Btn>
    </div>
  );
}
