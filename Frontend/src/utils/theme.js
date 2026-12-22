// Colour sets. Every colour in the code is written as var(--name, #oldColour), so
// "classic" just removes these and the old colours come back exactly as they were.
// The TMC 2nd design. Both sets use the new screens; only the colours differ.
// Noto Sans everywhere (bold headings), Noto Sans Devanagari for Hindi.
// 2nd design text sizes: small text on staff, admin and super admin pages grows to 16-17px.
// Pages write fontSize: 'var(--fs-13, 13px)', so Classic keeps its old sizes.
const FS = { 'fs-10-5': '13px', 'fs-11': '14px', 'fs-11-5': '14px', 'fs-12': '15px', 'fs-12-5': '15px', 'fs-13': '16px', 'fs-13-5': '16px', 'fs-14': '16px', 'fs-14-5': '16.5px', 'fs-15': '17px', 'fs-15-5': '17px' };
const FONT = { font: "'Noto Sans', 'Noto Sans Devanagari'", 'font-head': "'Noto Sans', 'Noto Sans Devanagari', sans-serif", 'head-weight': '700' };
const STATUS = { green: '#1E6B41', 'green-bg': '#DCEBDD', amber: '#8A5300', blue: '#2B5788', 'blue-bg': '#E3ECF6', purple: '#5F4A86' };

// "New" = Ink: black and marigold.
const NEW = {
  ...FONT, ...FS, ...STATUS,
  accent: '#1B1A17', 'accent-dark': '#A3341F', 'accent-light': '#EFECE5',
  text: '#1B1A17', muted: '#57534B', faint: '#8C877B', 'border-strong': '#C9C4B8', border: '#E9E6DF', soft: '#F5F3EE', bg: '#FAF9F6',
  'amber-bg': '#F9E7C3', nonveg: '#A3341F',
  'side-bg': '#1B1A17', 'side-text': '#F5F3EE', 'side-muted': '#C9C4B8', 'side-line': '#35332D', 'side-soft': '#2F2C25',
  'side-on-bg': '#F2A625', 'side-on-text': '#1B1A17',
  brass: '#F2A625', 'brass-light': '#F9E7C3', 'brass-dark': '#8A5300', linen: '#EFECE5',
};

// "Chilli": the same screens in chilli red and maroon.
const CHILLI = {
  ...FONT, ...FS, ...STATUS,
  accent: '#B0341A', 'accent-dark': '#8A2510', 'accent-light': '#FBE5DC',
  text: '#2A1916', muted: '#6A554F', faint: '#8F7770', 'border-strong': '#CDB8AE', border: '#E8DCD4', soft: '#F5ECE6', bg: '#FBF7F4',
  'amber-bg': '#FCEFD2', nonveg: '#9C2B1B',
  'side-bg': '#3B1512', 'side-text': '#FBF7F4', 'side-muted': '#E3CFC8', 'side-line': '#5A241D', 'side-soft': '#4A1C17',
  'side-on-bg': '#E3AC48', 'side-on-text': '#2A1916',
  brass: '#E3AC48', 'brass-light': '#FCEFD2', 'brass-dark': '#5E3E00', linen: '#FBE5DC',
};

const SETS = { chilli: CHILLI, new: NEW };
const KEYS = [...new Set(Object.values(SETS).flatMap(Object.keys))];
export const THEMES = [['new', 'Ink'], ['chilli', 'Chilli'], ['classic', 'Classic']];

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
  document.documentElement.dataset.look = pick;
  // Ink and Chilli both use the TMC screens; tmc.css styles fields only then.
  if (pick === 'classic') delete document.documentElement.dataset.tmc;
  else document.documentElement.dataset.tmc = '';
  localStorage.setItem('theme', pick);
}

// On page open use the last colours seen on this device, so there is no flash of the other set.
applyTheme(localStorage.getItem('theme'));
