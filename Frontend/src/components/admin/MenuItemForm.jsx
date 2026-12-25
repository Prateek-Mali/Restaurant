import { useMenuTaxonomy, getSections, getGroups, getSubgroups, needsSubgroup } from '../../hooks/useMenuTaxonomy';
import { ComboPicker } from './ComboPicker';
import { Problem } from '../Problem';
import { PhotoPicker, isUploaded } from './PhotoPicker';
import { Drawer, Field, OnOff, inputStyle } from './Classic';

// Section → group → cuisine choices for the dish form (used by both looks).
export function useCategory(form, onChange) {
  const { taxonomy, loading, failed, reload } = useMenuTaxonomy();

  const sections = getSections(taxonomy);
  const groups = getGroups(taxonomy, form.section);
  const subgroups = getSubgroups(taxonomy, form.section, form.group);
  const showSubgroup = needsSubgroup(taxonomy, form.section, form.group);

  // Changing a parent invalidates its children — a leftover "hyderabadi" under Veg
  // would be rejected by the server, so reset downward on every change.
  function changeSection(section) {
    const firstGroup = getGroups(taxonomy, section)[0]?.key ?? '';
    const firstSub = getSubgroups(taxonomy, section, firstGroup)[0]?.key ?? '';
    onChange({ ...form, section, group: firstGroup, subgroup: firstSub });
  }

  function changeGroup(group) {
    const firstSub = getSubgroups(taxonomy, form.section, group)[0]?.key ?? '';
    onChange({ ...form, group, subgroup: firstSub });
  }

  const problem = failed && <Problem onRetry={reload}>Could not load the categories.</Problem>;
  return { taxonomy, loading, problem, sections, groups, subgroups, showSubgroup, changeSection, changeGroup };
}

const note = { fontSize: 'var(--fs-11-5, 11.5px)', color: 'var(--muted, #6B7280)', marginTop: 4 };
const addLink = { fontSize: 'var(--fs-13, 13px)', fontWeight: 600, color: 'var(--accent, #DC2626)', cursor: 'pointer' };
const removeX = { cursor: 'pointer', color: 'var(--accent-dark, #B91C1C)', fontWeight: 600, padding: '0 4px' };
const divider = <div style={{ height: 1, background: 'var(--border, #E5E7EB)', margin: '4px 0' }} />;

export function MenuItemForm({ mode, id, menu, form, ingredients, onChange, onUploading, ...drawer }) {
  const { taxonomy, loading, problem, sections, groups, subgroups, showSubgroup, changeSection, changeGroup } = useCategory(form, onChange);
  const put = (k) => (v) => onChange({ ...form, [k]: v });
  const set = (k) => (e) => put(k)(e.target.value);
  const setRow = (idx, patch) => put('recipe')(form.recipe.map((x, j) => (j === idx ? { ...x, ...patch } : x)));
  const select = (label, value, onPick, list) => (
    <Field label={label}>
      <select value={value} onChange={(e) => onPick(e.target.value)} style={inputStyle}>
        {list.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
    </Field>
  );

  return (
    <Drawer title={mode === 'add' ? 'Add menu item' : 'Edit menu item'} width={440} saveLabel="Save item" {...drawer}>
      <Field label="Name"><input value={form.name} onChange={set('name')} style={inputStyle} /></Field>
      <Field label="Description"><textarea value={form.description} onChange={set('description')} style={{ ...inputStyle, resize: 'vertical', minHeight: 60 }} /></Field>
      <Field label="Name in Hindi (optional)"><input value={form.nameHi} onChange={set('nameHi')} placeholder="जैसे: पनीर टिक्का" style={inputStyle} /></Field>
      <Field label="Description in Hindi (optional)"><textarea value={form.descriptionHi} onChange={set('descriptionHi')} style={{ ...inputStyle, resize: 'vertical', minHeight: 50 }} /></Field>
      <Field label="Price (₹)"><input type="number" min="0" step="0.01" value={form.price} onChange={set('price')} style={inputStyle} /></Field>

      <div><div style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, marginBottom: 6, color: 'var(--text, #1F2937)' }}>Combo (optional)</div><ComboPicker {...{ form, menu, id, onChange }} /></div>

      <Field label="Price per area (optional): tables in this area pay this instead">
        <OptionRows rows={form.areaPrices} cols={[['area', 'AC hall', 'text', 2], ['price', '₹', 'number', 1]]} blank={{ area: '', price: '' }} addLabel="+ Add area price" onRows={put('areaPrices')} />
        {form.areaPrices.length > 0 && form.variants.length > 0 && <div style={note}>Sizes keep their own prices in every area.</div>}
      </Field>

      <Field label="Sizes (optional): customer must pick one, its price replaces the price above">
        <OptionRows rows={form.variants} cols={[['name', 'Half', 'text', 2], ['price', '₹', 'number', 1], ['portion', 'Recipe ×', 'number', 1]]} blank={{ name: '', price: '', portion: '' }} addLabel="+ Add size" onRows={put('variants')} />
        {form.variants.length > 0 && <div style={note}>Recipe × = share of the recipe one plate uses: Half 0.5, Full 1 (empty = 1).</div>}
      </Field>

      <Field label="Add-ons (optional): extras the customer can tick">
        <OptionRows rows={form.addons} cols={[['name', 'Extra cheese', 'text', 2], ['price', '₹', 'number', 1]]} blank={{ name: '', price: '' }} addLabel="+ Add add-on" onRows={put('addons')} />
      </Field>

      <Field label="Recipe for 1 plate (optional, uses Ingredients & Stock)">
        {ingredients.length === 0 ? (
          <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: 'var(--muted, #6B7280)' }}>Add ingredients first on the Ingredients &amp; Stock page.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {form.recipe.map((r, idx) => (
              <div key={idx} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <select value={r.ingredient} onChange={(e) => setRow(idx, { ingredient: e.target.value })} style={{ ...inputStyle, flex: 2 }}>
                  <option value="">Pick ingredient</option>
                  {ingredients.map((i) => <option key={i._id} value={i._id}>{i.name}</option>)}
                </select>
                <input type="number" min="0" step="any" value={r.qty} onChange={(e) => setRow(idx, { qty: e.target.value })} placeholder="Qty" style={{ ...inputStyle, flex: 1 }} />
                <span style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: 'var(--muted, #6B7280)', width: 28 }}>{ingredients.find((i) => i._id === r.ingredient)?.unit}</span>
                <span onClick={() => put('recipe')(form.recipe.filter((_, j) => j !== idx))} style={removeX}>×</span>
              </div>
            ))}
            <span onClick={() => put('recipe')([...form.recipe, { ingredient: '', qty: '' }])} style={addLink}>+ Add ingredient</span>
          </div>
        )}
      </Field>

      <Field label="Station (who makes it; empty = Kitchen)">
        <input list="stations" value={form.station} onChange={set('station')} placeholder="Kitchen" style={inputStyle} />
        <datalist id="stations"><option value="Kitchen" /><option value="Bar" /><option value="Tandoor" /></datalist>
      </Field>
      <Field label="Stock left (leave empty = no limit)"><input type="number" min="0" step="1" value={form.stock} onChange={set('stock')} placeholder="e.g. 20 plates" style={inputStyle} /></Field>
      <Field label="Food type">
        <select value={{ true: 'veg', false: 'nonveg' }[form.isVeg] || ''} onChange={(e) => put('isVeg')({ veg: true, nonveg: false }[e.target.value] ?? null)} style={inputStyle}>
          <option value="veg">🟢 Veg</option>
          <option value="nonveg">🔴 Non-veg</option>
          <option value="">Not marked</option>
        </select>
      </Field>

      {divider}
      {loading ? (
        <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)' }}>Loading categories…</div>
      ) : problem || (
        <>
          {select('Section', form.section, changeSection, sections)}
          {select('Group', form.group, changeGroup, groups)}
          {/* Only Mains goes three levels deep. */}
          {showSubgroup && select('Cuisine', form.subgroup, put('subgroup'), subgroups)}
          <div style={{ ...note, marginTop: -6 }}>
            {[taxonomy?.[form.section]?.label, taxonomy?.[form.section]?.groups?.[form.group]?.label, showSubgroup && subgroups.find((s) => s.key === form.subgroup)?.label].filter(Boolean).join(' · ')}
          </div>
        </>
      )}
      {divider}

      <Field label="Dish photo (optional)">
        {form.imageUrl && <img src={form.imageUrl} alt="" style={{ width: 104, height: 104, objectFit: 'cover', borderRadius: 12, display: 'block', marginBottom: 8 }} />}
        <PhotoPicker value={form.imageUrl} onPick={(url) => onChange((f) => ({ ...f, imageUrl: url }))} onBusy={onUploading} />
      </Field>
      <Field label="Or paste an image link"><input value={isUploaded(form.imageUrl) ? '' : form.imageUrl} onChange={set('imageUrl')} placeholder="https://…" style={inputStyle} /></Field>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 }}>
        <div style={{ fontSize: 'var(--fs-13, 13px)', fontWeight: 600, color: 'var(--text, #1F2937)' }}>Available on menu</div>
        <OnOff on={form.isAvailable} onClick={() => put('isAvailable')(!form.isAvailable)} aria-label="Available on menu" />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 }}>
        <div style={{ fontSize: 'var(--fs-13, 13px)', fontWeight: 600, color: 'var(--text, #1F2937)' }}>Show first in its category</div>
        <OnOff on={form.top} onClick={() => put('top')(!form.top)} aria-label="Show first in its category" />
      </div>
    </Drawer>
  );
}

// Small editable list: one row per size or add-on.
function OptionRows({ rows, cols, blank, addLabel, onRows }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {rows.map((r, idx) => (
        <div key={idx} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {cols.map(([key, placeholder, type, flex]) => (
            <input
              key={key}
              type={type}
              min={type === 'number' ? '0' : undefined}
              step={type === 'number' ? 'any' : undefined}
              value={r[key] ?? ''}
              placeholder={placeholder}
              onChange={(e) => onRows(rows.map((x, j) => (j === idx ? { ...x, [key]: e.target.value } : x)))}
              style={{ ...inputStyle, flex, minWidth: 0 }}
            />
          ))}
          <span onClick={() => onRows(rows.filter((_, j) => j !== idx))} style={removeX}>×</span>
        </div>
      ))}
      <span onClick={() => onRows([...rows, blank])} style={addLink}>{addLabel}</span>
    </div>
  );
}
