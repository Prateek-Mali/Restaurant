// Colour sets. Every colour in the code is written as var(--name, #oldColour), so
// "classic" just removes these and the old colours come back exactly as they were.
const CHILLI = {
  accent: '#C8411B', 'accent-dark': '#A83312', 'accent-light': '#FDE7DE',
  text: '#241C18', muted: '#5F554D', faint: '#786D63', 'border-strong': '#94887C', border: '#E4DACE', soft: '#F3EDE5', bg: '#FBF8F4',
  green: '#23774A', 'green-bg': '#E1F2E7', amber: '#8A5600', 'amber-bg': '#FCEFCF', blue: '#1F5FA8', 'blue-bg': '#E3EEFA', purple: '#6B46A8', nonveg: '#9C2B1B',
};

export function applyTheme(name) {
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(CHILLI)) (name === 'chilli' ? root.setProperty(`--${k}`, v) : root.removeProperty(`--${k}`));
  localStorage.setItem('theme', name === 'chilli' ? 'chilli' : 'classic');
}

// On page open use the last colours seen on this device, so there is no flash of the other set.
applyTheme(localStorage.getItem('theme'));
