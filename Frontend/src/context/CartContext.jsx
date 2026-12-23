import { createContext, useState } from 'react';

export const CartContext = createContext(null);

// One cart line per dish + size + add-ons, so "Half" and "Full" are separate lines.
// A plain dish's key is just its id. price here is only for showing the total;
// the server prices every line again from the menu.
export function lineKey(menuItem, variant, addons = []) {
  return [menuItem._id, variant || '', ...addons].join('|');
}

export function CartProvider({ children }) {
  const [lines, setLines] = useState({});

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
          label: [variant ? `${menuItem.name} (${variant.name})` : menuItem.name, extras.length ? `+ ${addons.join(', ')}` : ''].join(' ').trim(),
          price: (variant ? variant.price : menuItem.price) + extras.reduce((s, a) => s + a.price, 0),
          quantity: (prev[key]?.quantity || 0) + moved,
          note: prev[key]?.note || all[replaceKey]?.note,
        },
      };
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
    setLines({});
  }

  const lineList = Object.values(lines);
  const totalQuantity = lineList.reduce((sum, l) => sum + l.quantity, 0);
  const subtotal = lineList.reduce((sum, l) => sum + l.price * l.quantity, 0);

  return (
    <CartContext.Provider
      value={{ lines, lineList, totalQuantity, subtotal, addItem, incItem, decItem, setNote, removeItem, clearCart }}
    >
      {children}
    </CartContext.Provider>
  );
}
