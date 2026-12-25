import { createContext, useEffect, useState } from 'react';
import { dishName } from '../utils/happyHour';

export const CartContext = createContext(null);

// One cart line per dish + size + add-ons, so "Half" and "Full" are separate lines.
// A plain dish's key is just its id. price here is only for showing the total;
// the server prices every line again from the menu.
export function lineKey(menuItem, variant, addons = []) {
  return [menuItem._id, variant || '', ...addons].join('|');
}

// What one costs now, with its size and add-ons.
const priceOf = (menuItem, variant, addons) =>
  (menuItem.variants?.find((v) => v.name === variant)?.price ?? menuItem.price) + (menuItem.addons || []).filter((a) => addons.includes(a.name)).reduce((s, a) => s + a.price, 0);

// saveAs: a name to keep the cart under, so a page refresh doesn't empty it (gone when the tab is closed).
const saved = (name) => {
  try { return JSON.parse(sessionStorage.getItem(name)) || {}; } catch { return {}; }
};
export function CartProvider({ children, saveAs }) {
  const [lines, setLines] = useState(() => (saveAs ? saved(saveAs) : {}));
  useEffect(() => {
    if (saveAs) try { sessionStorage.setItem(saveAs, JSON.stringify(lines)); } catch { /* storage is blocked */ }
  }, [saveAs, lines]);

  // replaceKey: the cart line being edited. It is swapped for the new choice, keeping its
  // quantity; if the new choice is already in the cart the two lines join.
  function addItem(menuItem, choice = {}, replaceKey) {
    // Keep add-ons in menu order so the same picks always make the same line.
    const addons = (menuItem.addons || []).map((a) => a.name).filter((n) => (choice.addons || []).includes(n));
    const variant = menuItem.variants?.find((v) => v.name === choice.variant);
    const extras = (menuItem.addons || []).filter((a) => addons.includes(a.name));
    const key = lineKey(menuItem, variant?.name, addons);
    setLines((all) => {
      const moved = replaceKey ? all[replaceKey]?.quantity || 1 : 1;
      const prev = { ...all };
      if (replaceKey) delete prev[replaceKey];
      return {
        ...prev,
        [key]: {
          key,
          menuItem,
          variant: variant?.name,
          addons,
          label: [variant ? `${menuItem.name} (${variant.name})` : dishName(menuItem), extras.length ? `+ ${addons.join(', ')}` : ''].join(' ').trim(),
          price: priceOf(menuItem, variant?.name, addons),
          quantity: (prev[key]?.quantity || 0) + moved,
          note: prev[key]?.note || all[replaceKey]?.note,
        },
      };
    });
  }

  // The menu's prices changed (happy hour started or ended): the cart follows.
  function reprice(menu) {
    setLines((all) => {
      let changed = false;
      const next = Object.fromEntries(Object.entries(all).map(([key, l]) => {
        const menuItem = menu.find((m) => m._id === l.menuItem._id);
        const price = menuItem ? priceOf(menuItem, l.variant, l.addons) : l.price;
        if (price === l.price) return [key, l];
        changed = true;
        return [key, { ...l, menuItem, price }];
      }));
      return changed ? next : all;
    });
  }

  function incItem(key) {
    setLines((prev) => ({ ...prev, [key]: { ...prev[key], quantity: prev[key].quantity + 1 } }));
  }

  function decItem(key) {
    setLines((prev) => {
      const next = { ...prev };
      const quantity = (next[key]?.quantity || 0) - 1;
      if (quantity <= 0) delete next[key];
      else next[key] = { ...next[key], quantity };
      return next;
    });
  }

  function setNote(key, note) {
    setLines((prev) => ({ ...prev, [key]: { ...prev[key], note } }));
  }

  function removeItem(key) {
    setLines(({ [key]: removed, ...rest }) => rest);
  }

  function clearCart() {
    // At once, not in the effect: the page may close first, and the old dishes would be ordered and paid again.
    if (saveAs) try { sessionStorage.removeItem(saveAs); } catch { /* storage is blocked */ }
    setLines({});
  }

  const lineList = Object.values(lines);
  const totalQuantity = lineList.reduce((sum, l) => sum + l.quantity, 0);
  const subtotal = lineList.reduce((sum, l) => sum + l.price * l.quantity, 0);

  return (
    <CartContext.Provider
      value={{ lines, lineList, totalQuantity, subtotal, addItem, reprice, incItem, decItem, setNote, removeItem, clearCart }}
    >
      {children}
    </CartContext.Provider>
  );
}
