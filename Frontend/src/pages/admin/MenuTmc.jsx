import { askBox } from '../../utils/askBox';
import { useState } from 'react';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { D, VegMarkNew } from '../../components/tmc/Customer';
import { IconButton, StaffButton, Switch } from '../../components/tmc/Staff';
import { Empty, IconInput, PageHead, Pill, RED, Segments, Table, col, line, page, plainInput, small, td } from '../../components/tmc/Admin';
import { thumb } from '../../components/customer/MenuItemCard';
import { Problem } from '../../components/Problem';
import { useMenuTaxonomy, getSections } from '../../hooks/useMenuTaxonomy';
import { formatCurrency } from '../../utils/formatCurrency';

const SECTION_ICON = { starters: 'hot', mains: 'kitchen', desserts: 'new', beverages: 'bar' };

export function DishPhoto({ url, width = 44, height = 48, radius = 9 }) {
  return (
    <span style={{ width, height, borderRadius: radius, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: D.mut, background: url ? `url("${thumb(url)}") center/cover, ${D.soft}` : D.soft }}>
      {!url && <TmcIcon name="photo" size={20} />}
    </span>
  );
}

// Menu items screen of the 2nd design. ManageMenu.jsx holds the data and the saving.
export function MenuTmc({ items, loading, busy, onAdd, onCategories, onHappy, onCombo, onEdit, onToggle, onDelete }) {
  const { taxonomy, failed, reload } = useMenuTaxonomy();
  const [section, setSection] = useState('');
  const [q, setQ] = useState('');
  const find = q.trim().toLowerCase();
  const shown = items.filter((m) => (!section || m.section === section) && (!find || `${m.name} ${m.nameHi || ''} ${m.categoryPath || ''}`.toLowerCase().includes(find)));

  return (
    <div style={page}>
      <PageHead title="Menu items" sub={loading ? 'Loading menu…' : `${items.length} dishes, ${items.filter((i) => i.isAvailable).length} available`}>
        <StaffButton kind="second" icon="menu" onClick={onCategories}>Categories</StaffButton>
        <StaffButton kind="second" icon="time" onClick={onHappy}>Happy hour</StaffButton>
        <StaffButton kind="second" icon="add" onClick={onCombo}>Add combo</StaffButton>
        <StaffButton icon="add" onClick={onAdd}>Add menu item</StaffButton>
      </PageHead>

      {failed && <Problem onRetry={reload}>Could not load the categories.</Problem>}
      <div style={{ ...line, gap: 12 }}>
        <Segments options={[['', 'All', 'menu'], ...getSections(taxonomy).map((s) => [s.key, s.label, SECTION_ICON[s.key]])]} value={section} onChange={setSection} />
        <IconInput icon="search" style={{ flex: '1 1 220px', minHeight: 50 }}>
          <input className="tmc-bare" aria-label="Search dishes" placeholder="Search dishes" value={q} onChange={(e) => setQ(e.target.value)} style={plainInput} />
        </IconInput>
      </div>

      <Table cols={[['Dish', '36%'], ['Category', '20%'], ['Price', '12%'], ['Available', '16%'], ['', '16%']]}>
        {!loading && !shown.length && <tr><td colSpan={5} style={td}><Empty>No dishes here.</Empty></td></tr>}
        {shown.map((m) => (
          <tr key={m._id}>
            <td style={td}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <DishPhoto url={m.imageUrl} />
                <span style={col}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}><VegMarkNew isVeg={m.isVeg} />{m.name}</span>
                  {m.nameHi && <span style={small}>{m.nameHi}</span>}
                  {m.comboText && <span style={small}>{m.comboText}</span>}
                  {m.comboProblem && <span style={{ ...small, color: RED }}>Not on the menu: {m.comboProblem}</span>}
                </span>
              </span>
            </td>
            <td style={{ ...td, color: D.mut }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16 }}><TmcIcon name={SECTION_ICON[m.section] || 'menu'} size={20} />{m.categoryPath}</span>
            </td>
            <td style={{ ...td, fontWeight: 600 }}>
              {formatCurrency(m.price)}
              {m.stock != null && m.stock > 0 && <div style={{ ...small, fontWeight: 500, color: m.stock <= 5 ? RED : D.mut }}>{m.stock} left</div>}
            </td>
            <td style={td}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Switch on={m.isAvailable} label={`${m.name} available`} disabled={busy(m._id)} onClick={() => onToggle(m._id)} />
                {(!m.isAvailable || m.stock === 0) && <Pill color={RED}>Sold out</Pill>}
              </span>
            </td>
            <td style={td}>
              <span style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <IconButton icon="edit" label={`Edit ${m.name}`} onClick={() => onEdit(m)} />
                <IconButton icon="delete" color={RED} label={`Delete ${m.name}`} onClick={async () => (await askBox({ title: `Delete ${m.name}?`, text: 'It goes off the menu for good. Only sold out today? Use the switch instead.', ok: 'Delete' })) && onDelete(m._id)} />
              </span>
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
