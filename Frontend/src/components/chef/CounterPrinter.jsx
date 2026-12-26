import { useEffect, useRef, useState } from 'react';
import { useKitchenTickets } from '../../hooks/useKitchenTickets';
import { useSocket } from '../../hooks/useSocket';
import { autoPrint, printBill } from '../../utils/printBill';
import { BillPrint } from '../BillPrint';

// On the computer with the bill printer (switch on the Printer page): prints the bills waiters send from their phones,
// and the kitchen tickets if this computer is set to.
export function CounterPrinter() {
  const socket = useSocket();
  useKitchenTickets(socket);
  const [jobs, setJobs] = useState([]); // { id, bill, mark }
  const paper = useRef(null);

  useEffect(() => {
    if (!socket) return undefined;
    const join = () => socket.emit('join_kitchen', localStorage.getItem('token'), autoPrint.on());
    const onPrint = ({ bill, mark }, answer) => {
      setJobs((list) => [...list, { id: `${bill.billNo}-${Date.now()}`, bill, mark }]);
      answer();
    };
    join();
    socket.on('connect', join);
    socket.on('print_bill', onPrint);
    window.addEventListener('autoPrint', join);
    return () => {
      socket.off('connect', join);
      socket.off('print_bill', onPrint);
      window.removeEventListener('autoPrint', join);
    };
  }, [socket]);

  const job = jobs[0];
  useEffect(() => {
    if (!job) return undefined;
    const t = setTimeout(() => {
      printBill(paper.current.querySelector('.bill-print'));
      setJobs((list) => list.slice(1));
    }, 50);
    return () => clearTimeout(t);
  }, [job]);

  return job ? <div hidden ref={paper}><BillPrint key={job.id} bill={job.bill} mark={job.mark} /></div> : null;
}
