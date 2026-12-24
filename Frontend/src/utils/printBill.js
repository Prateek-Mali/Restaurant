// Prints on this computer's default printer. A website can't pick a printer or skip the print window by itself:
// Chrome started with --kiosk-printing does that (steps on the Printer page).
// Only the paper goes into a hidden frame, so the screen behind it never becomes blank paper or cuts a long bill.
// ponytail: made for an 80 mm roll (72 mm of print). A 58 mm printer needs its own width here.
export function printHtml(html) {
  const frame = document.createElement('iframe');
  frame.title = 'Print';
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
  let done = false;
  const print = () => {
    if (done || !frame.contentWindow) return;
    done = true;
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 60000); // Chrome may still be reading it after print() returns
  };
  frame.onload = print; // after the logo has loaded
  setTimeout(print, 3000); // a slow logo must not hold up the bill
  frame.srcdoc = html;
  document.body.appendChild(frame);
}

// The .bill-print paper on the screen. All black: a thermal printer turns grey into faint dots.
export function printBill(paper = document.querySelector('.bill-print')) {
  if (!paper) return;
  printHtml(`<!doctype html><html><head><meta charset="utf-8"><style>
    @page { margin: 0; }
    body { margin: 0; font-family: Arial, sans-serif; }
    .bill-print { position: static !important; width: auto !important; max-width: 72mm; margin: 0 auto; padding: 2mm 0 6mm; box-sizing: border-box; overflow-wrap: anywhere; }
    * { color: #000 !important; border-color: #000 !important; }
  </style></head><body>${paper.outerHTML}</body></html>`);
}

// Kept on this computer only: the one at the counter prints, a phone does not.
export const autoPrint = {
  on: () => localStorage.getItem('autoPrintBill') === '1',
  set: (on) => {
    if (on) localStorage.setItem('autoPrintBill', '1');
    else localStorage.removeItem('autoPrintBill');
    window.dispatchEvent(new Event('autoPrint')); // CounterPrinter starts or stops listening
  },
};
