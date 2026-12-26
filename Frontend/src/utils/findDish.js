// The customer's search. First what was typed, anywhere in the name or description. Only when no dish has it,
// names that are spelled almost like it: "panner" finds Paneer, "biriyani" finds Biryani.
const words = (text) => text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean)
  .map((w) => w.replace(/w/g, 'v').replace(/ph/g, 'f').replace(/(.)\1+/g, '$1')); // the usual double letters and swaps

// How many letters are wrong (missing, extra, other, or two swapped). begins: the word may go on, so a half typed one is found too.
function wrong(typed, word, begins) {
  const row = [Array.from({ length: word.length + 1 }, (_, i) => i)];
  for (let a = 1; a <= typed.length; a += 1) {
    row[a] = [a];
    for (let b = 1; b <= word.length; b += 1) {
      row[a][b] = Math.min(row[a - 1][b] + 1, row[a][b - 1] + 1, row[a - 1][b - 1] + (typed[a - 1] === word[b - 1] ? 0 : 1));
      if (a > 1 && b > 1 && typed[a - 1] === word[b - 2] && typed[a - 2] === word[b - 1]) row[a][b] = Math.min(row[a][b], row[a - 2][b - 2] + 1);
    }
  }
  return begins ? Math.min(...row[typed.length]) : row[typed.length][word.length];
}
// Short words must be right, or "dal" would find half of the menu.
const alike = (typed, word) => typed === word || (typed.length > 3 && typed[0] === word[0] && wrong(typed, word, typed.length > 4) <= (typed.length > 7 ? 2 : 1));

export function findDishes(dishes, text) {
  const q = text.trim().toLowerCase();
  if (!q) return dishes;
  const exact = dishes.filter((d) => `${d.name} ${d.description || ''} ${d.nameHi || ''} ${d.descriptionHi || ''}`.toLowerCase().includes(q));
  if (exact.length) return exact;
  const typed = words(q);
  return typed.length ? dishes.filter((d) => { const has = words(`${d.name} ${d.nameHi || ''}`); return typed.every((t) => has.some((w) => alike(t, w))); }) : [];
}
