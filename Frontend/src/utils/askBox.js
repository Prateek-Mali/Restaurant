// A small box that asks for a few values and waits: the payment PIN, or a new PIN with the admin's password.
// Made without React, because services/api.js opens it for any screen. One at a time.
let last = Promise.resolve();

// fields: [{ label, digits }], or { label, input: { type: 'number', … } } for a box that shows what is typed. Returns the typed values, or null when closed.
export function askBox(box) {
  const mine = last.then(() => show(box));
  last = mine.catch(() => {});
  return mine;
}

function el(tag, style, props, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  Object.assign(e.style, style);
  e.append(...kids);
  return e;
}

function show({ title, text, error, ok, fields }) {
  return new Promise((resolve) => {
    const button = { flex: '1', minHeight: '48px', borderRadius: '12px', border: '1px solid #1B1A17', font: 'inherit', fontWeight: '700', cursor: 'pointer' };
    const inputs = fields.map(({ digits, input }) => el('input', { display: 'block', width: '100%', boxSizing: 'border-box', height: '50px', marginTop: '6px', padding: '0 14px', borderRadius: '12px', border: '1px solid #8A8378', background: '#fff', color: '#1B1A17', fontSize: '20px' }, { type: 'password', autocomplete: 'off', required: Boolean(digits !== 'optional'), ...(digits && { inputMode: 'numeric', maxLength: 6 }), ...(input && { required: false, ...input }) }));
    const form = el('form', { display: 'flex', flexDirection: 'column', gap: '14px', margin: '0' }, { method: 'dialog' },
      el('h2', { margin: '0', fontSize: '21px' }, { textContent: title }),
      ...(text ? [el('p', { margin: '0', lineHeight: '1.45' }, { textContent: text })] : []),
      ...fields.map((f, i) => el('label', { fontWeight: '600' }, {}, f.label, inputs[i])),
      ...(error ? [(() => { const p = el('p', { margin: '0', color: '#A3341F', fontWeight: '600' }, { textContent: error }); p.setAttribute('role', 'alert'); return p; })()] : []),
      el('div', { display: 'flex', gap: '10px' }, {},
        el('button', { ...button, background: '#fff', color: '#1B1A17' }, { type: 'button', textContent: 'Cancel', onclick: () => dialog.close() }),
        el('button', { ...button, background: '#1E6B41', borderColor: '#1E6B41', color: '#fff' }, { type: 'submit', textContent: ok })));
    const dialog = el('dialog', { width: 'min(360px, calc(100vw - 32px))', boxSizing: 'border-box', padding: '20px', border: '0', borderRadius: '18px', background: '#fff', color: '#1B1A17', fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontSize: '16px' }, {}, form);
    dialog.setAttribute('aria-label', title);
    let values = null;
    form.onsubmit = () => { values = inputs.map((i) => i.value); };
    dialog.onclose = () => { dialog.remove(); resolve(values); };
    document.body.append(dialog);
    dialog.showModal();
    inputs[0].focus();
  });
}
