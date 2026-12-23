import { getSections, getGroups, getSubgroups, needsSubgroup } from '../../hooks/useMenuTaxonomy';
import { useIsNew } from '../../hooks/useLook';

// Three levels is a lot for a phone, so each row is its own horizontally scrollable
// strip and the third only appears for Mains (the only section with a cuisine level).
// Subgroups include an "All" option — someone browsing for "any veg dish" shouldn't
// have to guess a cuisine first.
// hideSections: the New look shows sections as photo categories on the menu page instead.
export function CategoryTabs({ taxonomy, section, group, subgroup, onChange, hideSections, hideSubgroups }) {
  const sections = getSections(taxonomy);
  const groups = getGroups(taxonomy, section);
  const subgroups = getSubgroups(taxonomy, section, group);
  const showSubgroups = !hideSubgroups && needsSubgroup(taxonomy, section, group);

  // Selecting a parent resets its children, otherwise you'd be left filtering Veg
  // dishes by a Non-Veg-only cuisine and see an empty list.
  function pickSection(nextSection) {
    const firstGroup = getGroups(taxonomy, nextSection)[0]?.key ?? '';
    onChange({ section: nextSection, group: firstGroup, subgroup: null });
  }

  function pickGroup(nextGroup) {
    onChange({ section, group: nextGroup, subgroup: null });
  }

  return (
    <div style={{ flexShrink: 0 }}>
      {!hideSections && <Strip>
        {sections.map((s) => (
          <Chip key={s.key} active={s.key === section} onClick={() => pickSection(s.key)} variant="section">
            {s.label}
          </Chip>
        ))}
      </Strip>}

      <Strip>
        {groups.map((g) => (
          <Chip key={g.key} active={g.key === group} onClick={() => pickGroup(g.key)} variant="group">
            {g.label}
          </Chip>
        ))}
      </Strip>

      {showSubgroups && (
        <Strip>
          <Chip active={!subgroup} onClick={() => onChange({ section, group, subgroup: null })} variant="sub">
            All
          </Chip>
          {subgroups.map((s) => (
            <Chip
              key={s.key}
              active={s.key === subgroup}
              onClick={() => onChange({ section, group, subgroup: s.key })}
              variant="sub"
            >
              {s.label}
            </Chip>
          ))}
        </Strip>
      )}
    </div>
  );
}

function Strip({ children }) {
  return (
    <div style={{ display: 'flex', gap: 8, padding: '6px 18px', overflowX: 'auto', scrollbarWidth: 'none', boxSizing: 'border-box' }}>
      {children}
    </div>
  );
}

// Each level is visually quieter than the one above it, so the hierarchy reads at a
// glance instead of looking like three identical rows of buttons.
const VARIANTS = {
  section: { on: { bg: 'var(--text, #1F1A17)', fg: '#fff', bd: 'var(--text, #1F1A17)' }, off: { bg: '#FFFFFF', fg: 'var(--text, #1F1A17)', bd: 'var(--border, #E2D9CD)' }, size: 15, weight: 500, pad: '10px 16px' },
  group: { on: { bg: 'var(--accent-light, #FEF2F2)', fg: 'var(--accent-dark, #B91C1C)', bd: 'var(--border, #FECACA)' }, off: { bg: 'transparent', fg: 'var(--muted, #57534E)', bd: 'var(--border, #EDE6DC)' }, size: 14, weight: 500, pad: '7px 13px' },
  sub: { on: { bg: 'var(--soft, #F5EFE7)', fg: 'var(--text, #1F1A17)', bd: 'transparent' }, off: { bg: 'transparent', fg: 'var(--muted, #6B6259)', bd: 'transparent' }, size: 13.5, weight: 400, pad: '5px 10px' },
};

// New look: linen pills, the open one black.
const NEW_VARIANTS = {
  section: { on: { bg: '#1B1A17', fg: '#fff', bd: '#1B1A17' }, off: { bg: 'var(--soft, #F5F3EE)', fg: 'var(--text, #1B1A17)', bd: 'transparent' }, size: 15, weight: 600, pad: '11px 16px' },
  group: { on: { bg: '#1B1A17', fg: '#fff', bd: '#1B1A17' }, off: { bg: 'var(--soft, #F5F3EE)', fg: 'var(--text, #1B1A17)', bd: 'transparent' }, size: 15, weight: 500, pad: '11px 16px' },
  sub: { on: { bg: 'var(--linen, #EFECE5)', fg: 'var(--text, #1B1A17)', bd: 'var(--text, #1B1A17)' }, off: { bg: 'transparent', fg: 'var(--muted, #66625A)', bd: 'var(--border, #E9E6DF)' }, size: 14, weight: 500, pad: '7px 12px' },
};

function Chip({ active, onClick, children, variant }) {
  const v = (useIsNew() ? NEW_VARIANTS : VARIANTS)[variant];
  const state = active ? v.on : v.off;

  return (
    <div
      onClick={onClick}
      style={{
        padding: v.pad,
        borderRadius: 999,
        fontSize: v.size,
        fontWeight: active ? Math.max(v.weight, 500) : v.weight,
        whiteSpace: 'nowrap',
        cursor: 'pointer',
        flexShrink: 0,
        background: state.bg,
        color: state.fg,
        border: `1px solid ${state.bd}`,
      }}
    >
      {children}
    </div>
  );
}
