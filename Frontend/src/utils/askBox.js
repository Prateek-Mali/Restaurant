// A small box that asks for a few values and waits: the payment PIN, or a new PIN with the admin's password.
// Made without React, because services/api.js opens it for any screen. One at a time.
let last = Promise.resolve();

// fields: [{ label, digits }], or { label, input: { type: 'number', … } } for a box that shows what is typed, or { label, choices: [words] } to pick one ('Other' asks which). Returns the typed values, or null when closed.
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

// One word of a few. It looks like an input to show(): value and focus().
let groups = 0;
function pickOne(words) {
  const name = `pick${(groups += 1)}`;
  const radios = words.map((w) => el('input', { width: '20px', height: '20px', margin: '0', accentColor: '#1B1A17' }, { type: 'radio', name, value: w, required: true }));
  const other = el('input', { display: 'none', width: '100%', boxSizing: 'border-box', height: '50px', marginTop: '8px', padding: '0 14px', borderRadius: '12px', border: '1px solid #8A8378', background: '#fff', color: '#1B1A17', fontSize: '18px' }, { type: 'text', maxLength: 100, placeholder: 'What happened?' });
  other.setAttribute('aria-label', 'Other reason');
  const picked = () => radios.find((r) => r.checked)?.value;
  const grid = el('div', { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '6px' }, {}, ...radios.map((r) => el('label', { display: 'flex', alignItems: 'center', gap: '10px', minHeight: '48px', padding: '0 12px', borderRadius: '12px', border: '1px solid #8A8378', cursor: 'pointer' }, {}, r, r.value)));
  grid.onchange = () => { const on = picked() === 'Other'; other.style.display = on ? 'block' : 'none'; other.required = on; if (on) other.focus(); };
  const box = el('div', {}, {}, grid, other);
  return { box, get value() { return picked() === 'Other' ? other.value.trim() || 'Other' : picked() || ''; }, focus: () => radios[0].focus() };
}

function show({ title, text, error, ok, no = 'Cancel', fields = [] }) {
  return new Promise((resolve) => {
    const button = { flex: '1', minHeight: '48px', borderRadius: '12px', border: '1px solid #1B1A17', font: 'inherit', fontWeight: '700', cursor: 'pointer' };
    const inputs = fields.map(({ digits, input, choices }) => (choices ? pickOne(choices) : el('input', { display: 'block', width: '100%', boxSizing: 'border-box', height: '50px', marginTop: '6px', padding: '0 14px', borderRadius: '12px', border: '1px solid #8A8378', background: '#fff', color: '#1B1A17', fontSize: '20px' }, { type: 'password', autocomplete: 'off', required: Boolean(digits !== 'optional'), ...(digits && { inputMode: 'numeric', maxLength: 6 }), ...(input && { required: false, ...input }) })));
    const form = el('form', { display: 'flex', flexDirection: 'column', gap: '14px', margin: '0' }, { method: 'dialog' },
      el('h2', { margin: '0', fontSize: '21px' }, { textContent: title }),
      ...(text ? [el('p', { margin: '0', lineHeight: '1.45' }, { textContent: text })] : []),
      ...fields.map((f, i) => (f.choices ? el('div', { fontWeight: '600' }, { role: 'radiogroup', ariaLabel: f.label }, f.label, inputs[i].box) : el('label', { fontWeight: '600' }, {}, f.label, inputs[i]))),
      ...(error ? [(() => { const p = el('p', { margin: '0', color: '#A3341F', fontWeight: '600' }, { textContent: error }); p.setAttribute('role', 'alert'); return p; })()] : []),
      el('div', { display: 'flex', gap: '10px' }, {},
        el('button', { ...button, background: '#fff', color: '#1B1A17' }, { type: 'button', textContent: no, onclick: () => dialog.close() }),
        el('button', { ...button, background: '#1E6B41', borderColor: '#1E6B41', color: '#fff' }, { type: 'submit', textContent: ok })));
    const dialog = el('dialog', { width: 'min(360px, calc(100vw - 32px))', boxSizing: 'border-box', padding: '20px', border: '0', borderRadius: '18px', background: '#fff', color: '#1B1A17', fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontSize: '16px' }, {}, form);
    dialog.setAttribute('aria-label', title);
    let values = null;
    form.onsubmit = () => { values = inputs.map((i) => i.value); };
    const left = () => dialog.close(); // Back was pressed: the question belongs to the screen it came from
    window.addEventListener('popstate', left);
    dialog.onclose = () => { window.removeEventListener('popstate', left); dialog.remove(); resolve(values); };
    document.body.append(dialog);
    dialog.showModal();
    (inputs[0] || form.querySelector('[type=submit]')).focus();
  });
}
