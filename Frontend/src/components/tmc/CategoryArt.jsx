// Small drawings for the menu's categories, in the colours of the TMC waiting pictures.
// Keys are the section keys of backend/src/config/menuTaxonomy.js.
const steam = (d) => <path d={d} fill="none" stroke="#A9A393" strokeWidth="2" strokeLinecap="round" />;

const ART = {
  // A samosa and green chutney
  starters: (
    <>
      <ellipse cx="32" cy="48" rx="25" ry="6" fill="#FFFFFF" stroke="#C9C3B4" strokeWidth="1.5" />
      <path d="M22 17c2-2 4-2 5 0l12 26c1 2 0 4-3 4H13c-3 0-4-2-3-4Z" fill="#E9A13B" />
      <path d="M27 17l12 26c1 2 0 4-3 4h-5C30 36 28 26 24.500 15.700c1 0 2 .3 2.500 1.300Z" fill="#C46A2B" />
      <path d="M15 42c4 1.500 9 1.500 13 0M18 34c3 1 5 1 8 0" fill="none" stroke="#FFE3A3" strokeWidth="1.800" strokeLinecap="round" />
      <path d="M36 37h20c0 7-4 11-10 11s-10-4-10-11Z" fill="#4A463D" />
      <ellipse cx="46" cy="37" rx="10" ry="3.500" fill="#7C9A55" />
      <path d="M42 36.500c2-1 4-1 6 0" fill="none" stroke="#DCE8C4" strokeWidth="1.500" strokeLinecap="round" />
    </>
  ),
  // Curry with paneer in a kadhai
  mains: (
    <>
      {steam('M25 19c-3-4 3-6 0-10M36 19c-3-4 3-6 0-10')}
      <path d="M9 32c-5-1-5 7 1 7M55 32c5-1 5 7-1 7" fill="none" stroke="#4A463D" strokeWidth="3" strokeLinecap="round" />
      <path d="M9 31h46c0 14-9 23-23 23S9 45 9 31Z" fill="#2E2C27" />
      <path d="M14 38c2 7 7 11 13 12" fill="none" stroke="#6E695D" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="32" cy="31" rx="23" ry="8" fill="#4A463D" />
      <ellipse cx="32" cy="31" rx="19.500" ry="6" fill="#E4701E" />
      <path d="M20 28l7-1.500 2 4-7 1.500ZM35 32l7-2 2 3.500-7 1.500Z" fill="#FFF3D6" />
      <path d="M31 28c2-4 7-4 9-2-1 3-6 4-9 2Z" fill="#7C9A55" />
    </>
  ),
  // Kulfi with pistachio
  desserts: (
    <g transform="rotate(14 32 32)">
      <path d="M29.500 44h5v13a2.500 2.500 0 0 1-5 0Z" fill="#D9A86C" />
      <path d="M24 13c1-6 15-6 16 0l4 29c0 3-2 5-5 5H25c-3 0-5-2-5-5Z" fill="#F7D488" />
      <path d="M36 9.500c2 .6 3.700 1.700 4 3.500l4 29c0 3-2 5-5 5h-4c3-12 3-25 1-37.500Z" fill="#EDB95A" />
      <path d="M27 15l-2.500 20" stroke="#FFF3D6" strokeWidth="2.500" strokeLinecap="round" />
      <g fill="#7C9A55"><circle cx="32" cy="17" r="1.800" /><circle cx="37" cy="25" r="1.800" /><circle cx="30.500" cy="29" r="1.800" /><circle cx="38" cy="37" r="1.800" /><circle cx="29" cy="41" r="1.800" /></g>
      <g fill="#C5503A"><circle cx="34" cy="33.500" r="1.300" /><circle cx="31.500" cy="22.500" r="1.300" /></g>
    </g>
  ),
  // Cutting chai in a glass
  beverages: (
    <>
      {steam('M27 17c-3-4 3-5 0-9M37 17c-3-4 3-5 0-9')}
      <ellipse cx="32" cy="54" rx="19" ry="4" fill="#FFFFFF" stroke="#C9C3B4" strokeWidth="1.500" />
      <path d="M18 21h28l-4 30a3 3 0 0 1-3 2.500H25a3 3 0 0 1-3-2.500Z" fill="#FFFFFF" stroke="#C9C3B4" strokeWidth="1.500" />
      <path d="M20 28h24l-3 21.500a2 2 0 0 1-2 1.700H25a2 2 0 0 1-2-1.700Z" fill="#C98146" />
      <ellipse cx="32" cy="28" rx="12" ry="2.800" fill="#EBCB92" />
      <path d="M27 34l1.500 13M32 34v13M37 34l-1.500 13" stroke="#A7622A" strokeWidth="1.500" strokeLinecap="round" />
    </>
  ),
};

export function CategoryArt({ section, size = 48 }) {
  if (!ART[section]) return null;
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">{ART[section]}</svg>;
}
