import { useMenuTaxonomy, getSections, getGroups, getSubgroups, needsSubgroup } from '../../hooks/useMenuTaxonomy';

// Section → group → cuisine choices for the dish form (used by both looks).
export function useCategory(form, onChange) {
  const { taxonomy, loading } = useMenuTaxonomy();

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

  return { taxonomy, loading, sections, groups, subgroups, showSubgroup, changeSection, changeGroup };
}

export function MenuItemForm({ mode, form, ingredients = [], onChange, onCancel, onSave, saving, error }) {
  const { taxonomy, loading, sections, groups, subgroups, showSubgroup, changeSection, changeGroup } = useCategory(form, onChange);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(43,36,32,0.35)', display: 'flex', justifyContent: 'flex-end', zIndex: 50 }}>
      <div style={{ background: '#FFFFFF', height: '100vh', width: 440, maxWidth: '92vw', padding: 28, boxSizing: 'border-box', overflowY: 'auto', boxShadow: '-8px 0 30px rgba(0,0,0,0.12)' }}>
        <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 700, fontSize: 18, color: 'var(--text, #1F2937)', marginBottom: 18 }}>
          {mode === 'add' ? 'Add menu item' : 'Edit menu item'}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Field label="Name">
            <input value={form.name} onChange={(e) => onChange({ ...form, name: e.target.value })} style={inputStyle} />
          </Field>

          <Field label="Description">
            <textarea
              value={form.description}
              onChange={(e) => onChange({ ...form, description: e.target.value })}
              style={{ ...inputStyle, resize: 'vertical', minHeight: 60 }}
            />
          </Field>

          <Field label="Name in Hindi (optional)">
            <input value={form.nameHi || ''} onChange={(e) => onChange({ ...form, nameHi: e.target.value })} placeholder="जैसे: पनीर टिक्का" style={inputStyle} />
          </Field>

          <Field label="Description in Hindi (optional)">
            <textarea
              value={form.descriptionHi || ''}
              onChange={(e) => onChange({ ...form, descriptionHi: e.target.value })}
              style={{ ...inputStyle, resize: 'vertical', minHeight: 50 }}
            />
          </Field>

          <Field label="Price (₹)">
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.price}
              onChange={(e) => onChange({ ...form, price: e.target.value })}
              style={inputStyle}
            />
          </Field>

          <Field label="Price per area (optional): tables in this area pay this instead">
            <OptionRows
              rows={form.areaPrices || []}
              cols={[['area', 'AC hall', 'text', 2], ['price', '₹', 'number', 1]]}
              blank={{ area: '', price: '' }}
              addLabel="+ Add area price"
              onRows={(areaPrices) => onChange({ ...form, areaPrices })}
            />
            {(form.areaPrices || []).length > 0 && (form.variants || []).length > 0 && (
              <div style={{ fontSize: 'var(--fs-11-5, 11.5px)', color: 'var(--muted, #6B7280)', marginTop: 4 }}>Sizes keep their own prices in every area.</div>
            )}
          </Field>

          <Field label="Sizes (optional): customer must pick one, its price replaces the price above">
            <OptionRows
              rows={form.variants || []}
              cols={[['name', 'Half', 'text', 2], ['price', '₹', 'number', 1], ['portion', 'Recipe ×', 'number', 1]]}
              blank={{ name: '', price: '', portion: '' }}
              addLabel="+ Add size"
              onRows={(variants) => onChange({ ...form, variants })}
            />
            {(form.variants || []).length > 0 && (
              <div style={{ fontSize: 'var(--fs-11-5, 11.5px)', color: 'var(--muted, #6B7280)', marginTop: 4 }}>Recipe × = share of the recipe one plate uses: Half 0.5, Full 1 (empty = 1).</div>
            )}
          </Field>

          <Field label="Add-ons (optional): extras the customer can tick">
            <OptionRows
              rows={form.addons || []}
              cols={[['name', 'Extra cheese', 'text', 2], ['price', '₹', 'number', 1]]}
              blank={{ name: '', price: '' }}
              addLabel="+ Add add-on"
              onRows={(addons) => onChange({ ...form, addons })}
            />
          </Field>

          <Field label="Recipe for 1 plate (optional, uses Ingredients & Stock)">
            {ingredients.length === 0 ? (
              <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: 'var(--muted, #6B7280)' }}>Add ingredients first on the Ingredients &amp; Stock page.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(form.recipe || []).map((r, idx) => {
                  const setRow = (patch) => onChange({ ...form, recipe: form.recipe.map((x, j) => (j === idx ? { ...x, ...patch } : x)) });
                  const unit = ingredients.find((i) => i._id === r.ingredient)?.unit || '';
                  return (
                    <div key={idx} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <select value={r.ingredient} onChange={(e) => setRow({ ingredient: e.target.value })} style={{ ...inputStyle, flex: 2 }}>
                        <option value="">Pick ingredient</option>
                        {ingredients.map((i) => (
                          <option key={i._id} value={i._id}>{i.name}</option>
                        ))}
                      </select>
                      <input type="number" min="0" step="any" value={r.qty} onChange={(e) => setRow({ qty: e.target.value })} placeholder="Qty" style={{ ...inputStyle, flex: 1 }} />
                      <span style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: 'var(--muted, #6B7280)', width: 28 }}>{unit}</span>
                      <span onClick={() => onChange({ ...form, recipe: form.recipe.filter((_, j) => j !== idx) })} style={{ cursor: 'pointer', color: 'var(--accent-dark, #B91C1C)', fontWeight: 600, padding: '0 4px' }}>×</span>
                    </div>
                  );
                })}
                <span onClick={() => onChange({ ...form, recipe: [...(form.recipe || []), { ingredient: '', qty: '' }] })} style={{ fontSize: 'var(--fs-13, 13px)', fontWeight: 600, color: 'var(--accent, #DC2626)', cursor: 'pointer' }}>
                  + Add ingredient
                </span>
              </div>
            )}
          </Field>

          <Field label="Station (who makes it; empty = Kitchen)">
            <input list="stations" value={form.station || ''} onChange={(e) => onChange({ ...form, station: e.target.value })} placeholder="Kitchen" style={inputStyle} />
            <datalist id="stations">
              <option value="Kitchen" />
              <option value="Bar" />
              <option value="Tandoor" />
            </datalist>
          </Field>

          <Field label="Stock left (leave empty = no limit)">
            <input
              type="number"
              min="0"
              step="1"
              value={form.stock ?? ''}
              onChange={(e) => onChange({ ...form, stock: e.target.value })}
              placeholder="e.g. 20 plates"
              style={inputStyle}
            />
          </Field>

          <Field label="Food type">
            <select
              value={form.isVeg === true ? 'veg' : form.isVeg === false ? 'nonveg' : ''}
              onChange={(e) => onChange({ ...form, isVeg: e.target.value === '' ? null : e.target.value === 'veg' })}
              style={inputStyle}
            >
              <option value="veg">🟢 Veg</option>
              <option value="nonveg">🔴 Non-veg</option>
              <option value="">Not marked</option>
            </select>
          </Field>

          <div style={{ height: 1, background: 'var(--border, #E5E7EB)', margin: '4px 0' }} />

          {loading ? (
            <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)' }}>Loading categories…</div>
          ) : (
            <>
              <Field label="Section">
                <select value={form.section} onChange={(e) => changeSection(e.target.value)} style={inputStyle}>
                  {sections.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Group">
                <select value={form.group} onChange={(e) => changeGroup(e.target.value)} style={inputStyle}>
                  {groups.map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </Field>

              {/* Only Mains goes three levels deep. */}
              {showSubgroup && (
                <Field label="Cuisine">
                  <select
                    value={form.subgroup || ''}
                    onChange={(e) => onChange({ ...form, subgroup: e.target.value })}
                    style={inputStyle}
                  >
                    {subgroups.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              <div style={{ fontSize: 'var(--fs-11-5, 11.5px)', color: 'var(--muted, #6B7280)', marginTop: -6 }}>
                {[
                  taxonomy?.[form.section]?.label,
                  taxonomy?.[form.section]?.groups?.[form.group]?.label,
                  showSubgroup ? subgroups.find((s) => s.key === form.subgroup)?.label : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </>
          )}

          <div style={{ height: 1, background: 'var(--border, #E5E7EB)', margin: '4px 0' }} />

          <Field label="Image URL (optional)">
            <input
              value={form.imageUrl || ''}
              onChange={(e) => onChange({ ...form, imageUrl: e.target.value })}
              placeholder="https://…"
              style={inputStyle}
            />
          </Field>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 }}>
            <div style={{ fontSize: 'var(--fs-13, 13px)', fontWeight: 600, color: 'var(--text, #1F2937)' }}>Available on menu</div>
            <div
              onClick={() => onChange({ ...form, isAvailable: !form.isAvailable })}
              style={{
                width: 38,
                height: 22,
                borderRadius: 999,
                background: form.isAvailable ? 'var(--green, #15803D)' : 'var(--border, #E5E7EB)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: form.isAvailable ? 'flex-end' : 'flex-start',
                padding: 2,
                cursor: 'pointer',
                boxSizing: 'border-box',
              }}
            >
              <div style={{ width: 18, height: 18, borderRadius: 999, background: '#fff' }} />
            </div>
          </div>
        </div>

        {error && <div style={{ marginTop: 14, fontSize: 'var(--fs-13, 13px)', color: 'var(--accent-dark, #B91C1C)', fontWeight: 600 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          <div
            onClick={onCancel}
            style={{ flex: 1, textAlign: 'center', padding: 13, borderRadius: 12, border: '1px solid var(--border, #E5E7EB)', fontWeight: 600, fontSize: 'var(--fs-14, 14px)', color: 'var(--text, #1F2937)', cursor: 'pointer' }}
          >
            Cancel
          </div>
          <div
            onClick={saving ? undefined : onSave}
            style={{
              flex: 1,
              textAlign: 'center',
              padding: 13,
              borderRadius: 12,
              background: saving ? 'var(--border, #E5E7EB)' : 'var(--accent, #DC2626)',
              color: saving ? 'var(--muted, #6B7280)' : '#fff',
              fontWeight: 700,
              fontSize: 'var(--fs-14, 14px)',
              cursor: saving ? 'default' : 'pointer',
            }}
          >
            {saving ? 'Saving…' : 'Save item'}
          </div>
        </div>
      </div>
    </div>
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
          <span onClick={() => onRows(rows.filter((_, j) => j !== idx))} style={{ cursor: 'pointer', color: 'var(--accent-dark, #B91C1C)', fontWeight: 600, padding: '0 4px' }}>×</span>
        </div>
      ))}
      <span onClick={() => onRows([...rows, blank])} style={{ fontSize: 'var(--fs-13, 13px)', fontWeight: 600, color: 'var(--accent, #DC2626)', cursor: 'pointer' }}>
        {addLabel}
      </span>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <div style={{ fontSize: 'var(--fs-12, 12px)', fontWeight: 600, color: 'var(--muted, #6B7280)', marginBottom: 6 }}>{label}</div>
      {children}
    </div>
  );
}

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '11px 12px',
  borderRadius: 10,
  border: '1px solid var(--border, #E5E7EB)',
  fontSize: 'var(--fs-14, 14px)',
  fontFamily: "'Public Sans', sans-serif",
  color: 'var(--text, #1F2937)',
};
