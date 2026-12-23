// The single source of truth for how the menu is organised.
//
// Served to the frontend via GET /api/menu/taxonomy rather than duplicated there,
// so the admin form's dropdowns, the customer's browsing tabs, and this server's
// validation can never drift apart. Change the menu structure here and everything
// follows — no frontend redeploy needed.
//
// Depth varies by section on purpose: Mains needs a cuisine level (Veg → Punjabi),
// while Starters/Desserts/Beverages only need hot vs cold.

const MENU_TAXONOMY = {
  starters: {
    label: 'Starters',
    groups: {
      cold: { label: 'Cold Starters', hint: 'Salads, chaat with curd, cold canapés' },
      hot: { label: 'Hot Starters', hint: 'Tikka, kebab, pakora, momos, fried snacks' },
    },
  },

  mains: {
    label: 'Main Menu',
    groups: {
      veg: {
        label: 'Veg',
        subgroups: {
          'south-indian': 'South Indian',
          'north-indian': 'Punjabi / North Indian',
          rajasthani: 'Rajasthani',
          gujarati: 'Gujarati',
          'street-food': 'Street Food Style',
          'indo-chinese': 'Indo-Chinese',
          italian: 'Italian',
          'fast-food': 'Burgers & Sandwiches',
        },
      },
      'non-veg': {
        label: 'Non-Veg',
        subgroups: {
          'south-indian': 'South Indian',
          'north-indian': 'Punjabi / North Indian',
          hyderabadi: 'Hyderabadi',
          bengali: 'Bengali',
          'coastal-goan': 'Coastal / Goan',
          'indo-chinese': 'Indo-Chinese',
          italian: 'Italian',
          'fast-food': 'Burgers & Sandwiches',
        },
      },
      bread: {
        label: 'Bread',
        subgroups: {
          tandoori: 'Tandoori',
          fried: 'Fried',
        },
      },
    },
  },

  desserts: {
    label: 'Desserts',
    groups: {
      cold: { label: 'Cold Desserts', hint: 'Ice cream, kulfi, gelato, falooda' },
      hot: { label: 'Hot Desserts', hint: 'Brownie, halwa, jalebi, malpua' },
    },
  },

  beverages: {
    label: 'Beverages',
    groups: {
      cold: { label: 'Cold Drinks', hint: 'Juice, soda, lassi, shakes' },
      hot: { label: 'Hot Drinks', hint: 'Tea, coffee, filter kaapi' },
    },
  },
};

const SECTIONS = Object.keys(MENU_TAXONOMY);

// The menu of one restaurant: the built-in categories with its own names, plus the ones it added.
// An added category is one level only (no cuisines). own: it can be deleted. was: its built-in name.
function taxonomyFor(restaurant) {
  const out = Object.fromEntries(Object.entries(MENU_TAXONOMY).map(([key, s]) => [key, { ...s, groups: { ...s.groups } }]));
  for (const { section, key, label } of restaurant?.categories || []) {
    const builtIn = MENU_TAXONOMY[section]?.groups[key];
    if (out[section]) out[section].groups[key] = builtIn ? { ...builtIn, label, was: builtIn.label } : { label, own: true };
  }
  return out;
}

const subgroupsOf = (taxonomy, section, group) => Object.keys(taxonomy[section]?.groups[group]?.subgroups || {});

// Returns an error string, or null when the combination is valid.
function validateCategory(taxonomy, { section, group, subgroup }) {
  if (!SECTIONS.includes(section)) {
    return `section must be one of: ${SECTIONS.join(', ')}`;
  }

  const validGroups = Object.keys(taxonomy[section].groups);
  if (!validGroups.includes(group)) {
    return `group for "${section}" must be one of: ${validGroups.join(', ')}`;
  }

  const validSubgroups = subgroupsOf(taxonomy, section, group);

  if (validSubgroups.length === 0) {
    return subgroup ? `"${section} / ${group}" does not take a subgroup` : null;
  }

  if (!validSubgroups.includes(subgroup)) {
    return `subgroup for "${section} / ${group}" must be one of: ${validSubgroups.join(', ')}`;
  }

  return null;
}

// Human-readable trail, e.g. "Main Menu · Non-Veg · Hyderabadi"
function categoryPath(taxonomy, { section, group, subgroup }) {
  const s = taxonomy[section];
  if (!s) return '';
  const g = s.groups[group];
  const parts = [s.label, g?.label, g?.subgroups?.[subgroup]].filter(Boolean);
  return parts.join(' · ');
}

module.exports = { MENU_TAXONOMY, SECTIONS, taxonomyFor, subgroupsOf, validateCategory, categoryPath };
