// Colour sets. Every colour in the code is written as var(--name, #oldColour), so
// "classic" just removes these and the old colours come back exactly as they were.
const CHILLI = {
  accent: '#C8411B', 'accent-dark': '#A83312', 'accent-light': '#FDE7DE',
  text: '#241C18', muted: '#5F554D', faint: '#786D63', 'border-strong': '#94887C', border: '#E4DACE', soft: '#F3EDE5', bg: '#FBF8F4',
  green: '#23774A', 'green-bg': '#E1F2E7', amber: '#8A5600', 'amber-bg': '#FCEFCF', blue: '#1F5FA8', 'blue-bg': '#E3EEFA', purple: '#6B46A8', nonveg: '#9C2B1B',
};

// "New": the TMC final design (Ink). Black buttons, warm linen background, yellow highlight,
// black sidebar, Hanken Grotesk text and Newsreader headings. accent-dark is the red for warnings.
const NEW = {
  accent: '#1B1A17', 'accent-dark': '#A3341F', 'accent-light': '#EFECE5',
  text: '#1B1A17', muted: '#66625A', faint: '#8C877B', 'border-strong': '#C9C4B8', border: '#E9E6DF', soft: '#F5F3EE', bg: '#FAF9F6',
  green: '#1E6B41', 'green-bg': '#DCEBDD', amber: '#8A5300', 'amber-bg': '#F9E7C3', blue: '#2B5788', 'blue-bg': '#E3ECF6', purple: '#5F4A86', nonveg: '#A3341F',
  font: "'Hanken Grotesk', Mukta", 'font-head': "Newsreader, Georgia, serif", 'head-weight': '500',
  'side-bg': '#1B1A17', 'side-text': '#F5F3EE', 'side-muted': '#C9C4B8', 'side-line': '#35332D', 'side-soft': '#2F2C25',
  'side-on-bg': '#F2A625', 'side-on-text': '#1B1A17',
  brass: '#F2A625', 'brass-light': '#F9E7C3', linen: '#EFECE5',
};

const SETS = { chilli: CHILLI, new: NEW };
const KEYS = [...new Set(Object.values(SETS).flatMap(Object.keys))];
export const THEMES = [['new', 'New'], ['classic', 'Classic'], ['chilli', 'Chilli']];

// Anything not 'classic' or 'chilli' (no choice saved yet) gets the new look.
export const themeName = (name) => (name === 'classic' || name === 'chilli' ? name : 'new');

// Which look is on right now, so a part can draw its New design or its old one (see hooks/useLook).
let look = 'new';
const listeners = new Set();
export const getLook = () => look;
export const subscribeLook = (fn) => (listeners.add(fn), () => listeners.delete(fn));

export function applyTheme(name) {
  const pick = themeName(name);
  if (pick !== look) {
    look = pick;
    listeners.forEach((fn) => fn());
  }
  const root = document.documentElement.style;
  KEYS.forEach((k) => root.removeProperty(`--${k}`));
  Object.entries(SETS[pick] || {}).forEach(([k, v]) => root.setProperty(`--${k}`, v));
  document.documentElement.dataset.look = pick; // lets tmc.css style fields only in the New look
  localStorage.setItem('theme', pick);
}

// On page open use the last colours seen on this device, so there is no flash of the other set.
applyTheme(localStorage.getItem('theme'));
