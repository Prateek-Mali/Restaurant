import { D, bare, VegMarkNew } from '../../components/tmc/Customer';
import { IconButton, StaffButton, Switch } from '../../components/tmc/Staff';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { ErrorLine, Field, PageHead, Panel, RED, col, field, line, page, picked, plainInput, small } from '../../components/tmc/Admin';
import { ComboPicker } from '../../components/admin/ComboPicker';
import { useCategory } from '../../components/admin/MenuItemForm';
import { PhotoPicker, isUploaded } from '../../components/admin/PhotoPicker';
import { DishPhoto } from './MenuTmc';

const pair = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 };

// Editable list: sizes, area prices, add-ons. cols: [[key, placeholder, type, flex]]
function Rows({ rows, cols, name, onRows }) {
  return rows.map((r, i) => (
    <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      {cols.map(([key, placeholder, type, flex]) => (
        <input key={key} type={type} aria-label={`${name}: ${placeholder}`} placeholder={placeholder} min={type === 'number' ? 0 : undefined} step={type === 'number' ? 'any' : undefined} value={r[key] ?? ''} onChange={(e) => onRows(rows.map((x, j) => (j === i ? { ...x, [key]: e.target.value } : x)))} style={{ ...field, flex }} />
      ))}
      <IconButton icon="delete" color={RED} label={`Remove ${r.name || r.area || name}`} onClick={() => onRows(rows.filter((_, j) => j !== i))} />
    </div>
  ));
}

// Add or edit dish: a full page in the 2nd design. ManageMenu.jsx holds the form and the saving.
export function DishTmc({ mode, id, menu, form, ingredients, onChange, onCancel, onSave, onUploading, saving, error }) {
  const cat = useCategory(form, onChange);
  const set = (k) => (e) => onChange({ ...form, [k]: e.target.value });
  const put = (k) => (v) => onChange({ ...form, [k]: v });
  const recipe = form.recipe || [];
  const setRow = (i, patch) => put('recipe')(recipe.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const stock = form.stock === '' || form.stock == null ? null : Number(form.stock);
  const select = (label, value, onPick, list) => (
    <Field label={label}>
      <select value={value} onChange={(e) => onPick(e.target.value)} style={field}>
        {list.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
    </Field>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
      style={page}
    >
      <PageHead title={mode === 'add' ? 'Add menu item' : 'Edit menu item'} sub="Only name and price are needed. The rest can wait.">
        <StaffButton kind="second" icon="close" onClick={onCancel}>Cancel</StaffButton>
        <StaffButton type="submit" icon="yes" disabled={saving}>{saving ? 'Saving…' : 'Save item'}</StaffButton>
      </PageHead>
      <ErrorLine>{error}</ErrorLine>

      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div style={{ ...col, gap: 18, flex: '3 1 480px', maxWidth: '100%' }}>
          <Panel title="Name" icon="edit">
            <div style={pair}>
              <Field label="Name"><input required value={form.name} onChange={set('name')} style={field} /></Field>
              <Field label="Name in Hindi"><input value={form.nameHi} onChange={set('nameHi')} placeholder="पनीर टिक्का" style={field} /></Field>
              <Field label="Description"><textarea value={form.description} onChange={set('description')} style={{ ...field, height: 84, padding: 12, resize: 'vertical' }} /></Field>
              <Field label="Description in Hindi"><textarea value={form.descriptionHi} onChange={set('descriptionHi')} style={{ ...field, height: 84, padding: 12, resize: 'vertical' }} /></Field>
            </div>
          </Panel>

          <Panel title="Price and place" icon="money">
            <div style={pair}>
              <Field label="Price" icon="money"><input required type="number" min="0" step="0.01" className="tmc-bare" value={form.price} onChange={set('price')} style={plainInput} /></Field>
              <div style={{ ...col, gap: 6, fontWeight: 600, fontSize: 16 }}>
                Food type
                <div style={{ display: 'flex', gap: 8 }}>
                  {[[true, 'Veg'], [false, 'Non-veg']].map(([v, label]) => (
                    // Tap the picked one again to leave the dish unmarked.
                    <button key={label} type="button" aria-pressed={form.isVeg === v} onClick={() => put('isVeg')(form.isVeg === v ? null : v)} style={{ ...bare, flex: 1, height: 48, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, whiteSpace: 'nowrap', boxShadow: `inset 0 0 0 1.5px ${D.line}`, ...(form.isVeg === v ? picked : null) }}>
                      <VegMarkNew isVeg={v} size={16} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {cat.problem}
              {!cat.loading && !cat.problem && (
                <>
                  {select('Section', form.section, cat.changeSection, cat.sections)}
                  {select('Group', form.group, cat.changeGroup, cat.groups)}
                  {cat.showSubgroup && select('Cuisine', form.subgroup || '', put('subgroup'), cat.subgroups)}
                </>
              )}
              <Field label="Station (who makes it)">
                <input list="stations" value={form.station || ''} onChange={set('station')} placeholder="Kitchen" style={field} />
                <datalist id="stations"><option value="Kitchen" /><option value="Bar" /><option value="Tandoor" /></datalist>
              </Field>
            </div>
          </Panel>

          <Panel title="Combo" icon="add">
            <ComboPicker {...{ form, menu, id, onChange }} />
          </Panel>

          <Panel title="Recipe for 1 plate" icon="recipe" right={ingredients.length > 0 && <StaffButton kind="quiet" icon="add" onClick={() => put('recipe')([...recipe, { ingredient: '', qty: '' }])}>Add ingredient</StaffButton>}>
            {recipe.map((r, i) => {
              const ing = ingredients.find((x) => x._id === r.ingredient);
              return (
                <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select aria-label="Ingredient" value={r.ingredient} onChange={(e) => setRow(i, { ingredient: e.target.value })} style={{ ...field, flex: 1 }}>
                    <option value="">Pick ingredient</option>
                    {ingredients.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}
                  </select>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, width: 130, flexShrink: 0 }}>
                    <input type="number" min="0" step="any" aria-label={`Amount of ${ing?.name || 'ingredient'}`} placeholder="Qty" value={r.qty} onChange={(e) => setRow(i, { qty: e.target.value })} style={{ ...field, flex: 1 }} />
                    <span style={{ ...small, width: 28 }}>{ing?.unit}</span>
                  </span>
                  <IconButton icon="delete" color={RED} label={`Remove ${ing?.name || 'ingredient'}`} onClick={() => put('recipe')(recipe.filter((_, j) => j !== i))} />
                </div>
              );
            })}
            <span style={small}>{ingredients.length ? 'Stock goes down by itself each time this dish is cooked.' : 'Add ingredients first on the Ingredients & stock page.'}</span>
          </Panel>
        </div>

        <div style={{ ...col, gap: 18, flex: '2 1 300px', maxWidth: '100%' }}>
          <Panel title="Dish photo" icon="photo">
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <DishPhoto url={form.imageUrl} width={104} height={124} radius={14} />
              <PhotoPicker value={form.imageUrl} onPick={(url) => onChange((f) => ({ ...f, imageUrl: url }))} onBusy={onUploading} />
            </div>
            <div style={{ display: 'flex' }}>
              <Field label="Or paste image link" icon="link" style={{ flex: 1 }}><input className="tmc-bare" value={isUploaded(form.imageUrl) ? '' : form.imageUrl} onChange={set('imageUrl')} placeholder="https://" style={plainInput} /></Field>
            </div>
          </Panel>

          <Panel title="Sizes" icon="eating" right={<StaffButton kind="quiet" icon="add" onClick={() => put('variants')([...form.variants, { name: '', price: '', portion: '' }])}>Add</StaffButton>}>
            <Rows name="Size" rows={form.variants} cols={[['name', 'Half', 'text', 2], ['price', '₹', 'number', 1.3], ['portion', 'Recipe ×', 'number', 1.3]]} onRows={put('variants')} />
            <span style={small}>{form.variants.length ? 'The size price replaces the price. Recipe ×: Half uses 0.5, Full uses 1.' : 'Half, Full. The customer picks one.'}</span>
            <div style={{ ...line, borderTop: `1px solid ${D.line}`, paddingTop: 14 }}>
              <span style={{ fontWeight: 600, flex: 1 }}>Price per area</span>
              <StaffButton kind="quiet" icon="add" onClick={() => put('areaPrices')([...form.areaPrices, { area: '', price: '' }])}>Add</StaffButton>
            </div>
            <Rows name="Area price" rows={form.areaPrices} cols={[['area', 'AC hall', 'text', 2], ['price', '₹', 'number', 1.3]]} onRows={put('areaPrices')} />
            <span style={small}>{form.areaPrices.length > 0 && form.variants.length > 0 ? 'Sizes keep their own prices in every area.' : 'Tables in this area pay this price instead.'}</span>
          </Panel>

          <Panel title="Add-ons" icon="extra-cheese" right={<StaffButton kind="quiet" icon="add" onClick={() => put('addons')([...form.addons, { name: '', price: '' }])}>Add</StaffButton>}>
            <Rows name="Add-on" rows={form.addons} cols={[['name', 'Extra cheese', 'text', 2], ['price', '+₹', 'number', 1]]} onRows={put('addons')} />
            {!form.addons.length && <span style={small}>Extras the customer can tick.</span>}
          </Panel>

          <Panel>
            <div style={line}>
              <TmcIcon name="stock" size={22} />
              <span style={{ ...col, flex: 1 }}><b style={{ fontWeight: 600 }}>Stock left</b><span style={small}>Empty means no limit</span></span>
              <IconButton icon="less" label="One less" disabled={!stock} onClick={() => put('stock')(Math.max(0, stock - 1))} />
              <input type="number" min="0" step="1" aria-label="Stock left" placeholder="–" value={form.stock ?? ''} onChange={set('stock')} style={{ ...field, width: 76, textAlign: 'center', fontWeight: 700 }} />
              <IconButton icon="add" label="One more" onClick={() => put('stock')((stock || 0) + 1)} />
            </div>
            <div style={{ ...line, borderTop: `1px solid ${D.line}`, paddingTop: 10 }}>
              <TmcIcon name="show" size={22} />
              <b style={{ fontWeight: 600, flex: 1 }}>Available on the menu</b>
              <Switch on={form.isAvailable} label="Available" onClick={() => put('isAvailable')(!form.isAvailable)} />
            </div>
            <div style={{ ...line, borderTop: `1px solid ${D.line}`, paddingTop: 10 }}>
              <TmcIcon name="menu" size={22} />
              <b style={{ fontWeight: 600, flex: 1 }}>Show at the top of the menu</b>
              <Switch on={form.top} label="Show at the top of the menu" onClick={() => put('top')(!form.top)} />
            </div>
          </Panel>
        </div>
      </div>
    </form>
  );
}
