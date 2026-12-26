import { useEffect, useState } from 'react';
import { sessionOf } from '../utils/session';
import menuService from '../services/menuService';

// The categories of one restaurant: of the scanned table (customer), or of the signed-in staff.
// Fetched once per page load and shared, rather than every component asking for it.
const cached = {};
const keyOf = (tableId) => tableId || sessionOf(localStorage.getItem('token'));

// After the admin changed the categories, so the next screen shows them at once.
export const keepTaxonomy = (taxonomy) => { cached[keyOf()] = taxonomy; };

export function useMenuTaxonomy(tableId) {
  const key = keyOf(tableId);
  const [taxonomy, setTaxonomy] = useState(cached[key] || null);
  const [loading, setLoading] = useState(!cached[key]);

  function load() {
    if (cached[key]) return;
    setLoading(true);
    menuService
      .getTaxonomy(tableId)
      .then((t) => {
        cached[key] = t;
        setTaxonomy(t);
      })
      .catch(() => setTaxonomy(null))
      .finally(() => setLoading(false));
  }
  useEffect(load, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return { taxonomy, loading, failed: !loading && !taxonomy, reload: load };
}

// ── Read helpers ────────────────────────────────────────────────────────────────
// Kept here so components never poke at the taxonomy's shape directly.

export function getSections(taxonomy) {
  return Object.entries(taxonomy || {}).map(([key, s]) => ({ key, label: s.label }));
}

export function getGroups(taxonomy, section) {
  const groups = taxonomy?.[section]?.groups || {};
  return Object.entries(groups).map(([key, g]) => ({ key, label: g.label, hint: g.hint, own: g.own, was: g.was }));
}

export function getSubgroups(taxonomy, section, group) {
  const subs = taxonomy?.[section]?.groups?.[group]?.subgroups || {};
  return Object.entries(subs).map(([key, label]) => ({ key, label }));
}

// Mains needs a cuisine; Starters/Desserts/Beverages stop at the group.
export function needsSubgroup(taxonomy, section, group) {
  return getSubgroups(taxonomy, section, group).length > 0;
}
