import { useEffect, useState } from 'react';
import menuService from '../../services/menuService';
import { MenuItemTable } from '../../components/admin/MenuItemTable';
import { MenuItemForm } from '../../components/admin/MenuItemForm';
import { ClassicHead } from '../../components/admin/Classic';
import ingredientService from '../../services/ingredientService';
import { useIsNew } from '../../hooks/useLook';
import { MenuTmc } from './MenuTmc';
import { DishTmc } from './DishTmc';
import { Categories } from '../../components/admin/Categories';
import { HappyHour } from '../../components/admin/HappyHour';
import { emptyPart } from '../../components/admin/ComboPicker';
import { Problem } from '../../components/Problem';
import { useAction } from '../../hooks/useAction';
import { Btn } from '../super/ui';
import { say } from '../../utils/say';
import { askBox } from '../../utils/askBox';
import { apiMessage } from '../../utils/apiMessage';

// Category is a path now: section → group → (subgroup, for Mains only).
const EMPTY_FORM = {
  name: '',
  description: '',
  nameHi: '',
  descriptionHi: '',
  price: '',
  section: 'starters',
  group: 'cold',
  subgroup: '',
  imageUrl: '',
  isAvailable: true,
  top: false,
  isVeg: null, // chosen for every new dish, never guessed
  stock: '',
  recipe: [],
  variants: [],
  addons: [],
  areaPrices: [],
  station: '',
  combo: [],
};

export function ManageMenu() {
  const isNew = useIsNew();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null); // null = a new dish
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [uploading, setUploading] = useState(false); // a dish photo is on its way
  const [categories, setCategories] = useState(false); // the categories box is open
  const [happy, setHappy] = useState(false); // the happy hour box is open
  const [ingredients, setIngredients] = useState([]);
  const [failed, setFailed] = useState(false); // the menu did not load
  const [noStock, setNoStock] = useState(false); // ingredients did not load
  const { run, busy, problem } = useAction();

  useEffect(() => {
    loadItems();
    loadIngredients();
  }, []);

  function loadIngredients() {
    setNoStock(false);
    ingredientService.getAll().then(setIngredients).catch(() => setNoStock(true));
  }

  function loadItems() {
    setLoading(true);
    setFailed(false);
    return menuService
      .getAllMenuItems()
      .then(setItems)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }

  function openForm(dish, id) {
    setForm(dish);
    setEditingId(id);
    setFormError('');
    setFormOpen(true);
  }
  const openAddForm = () => openForm(EMPTY_FORM, null);
  const openCombo = () => openForm({ ...EMPTY_FORM, combo: [emptyPart, emptyPart] }, null);

  function openEditForm(item) {
    const dish = {
      name: item.name,
      description: item.description || '',
      nameHi: item.nameHi || '',
      descriptionHi: item.descriptionHi || '',
      price: String(item.price),
      section: item.section,
      group: item.group,
      subgroup: item.subgroup || '',
      imageUrl: item.imageUrl || '',
      isAvailable: item.isAvailable,
      top: Boolean(item.top),
      isVeg: item.isVeg,
      stock: item.stock ?? '',
      recipe: (item.recipe || []).map((r) => ({ ingredient: String(r.ingredient), qty: r.qty })),
      variants: item.variants || [],
      addons: item.addons || [],
      areaPrices: item.areaPrices || [],
      station: item.station || '',
      combo: item.combo || [],
    };
    openForm(dish, item._id);
  }

  async function handleSave() {
    if (!editingId && form.isVeg === null && !form.combo.some((c) => c.menuItem)) return setFormError('Choose Veg or Non-veg.');
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        ...form,
        price: Number(form.price) || 0,
        // Empty box = stock not tracked.
        stock: form.stock === '' ? null : Math.max(0, Math.floor(Number(form.stock)) || 0),
        // Sections without a cuisine level must send null, not '' — the server
        // rejects a stray subgroup on e.g. Starters.
        subgroup: form.subgroup || null,
        // Rows without a name are left out; empty portion = full recipe.
        variants: form.variants
          .filter((v) => String(v.name).trim())
          .map((v) => ({ name: String(v.name).trim(), price: Number(v.price) || 0, portion: v.portion === '' || v.portion == null ? 1 : Number(v.portion) })),
        addons: form.addons.filter((a) => String(a.name).trim()).map((a) => ({ name: String(a.name).trim(), price: Number(a.price) || 0 })),
        combo: form.combo.filter((c) => c.menuItem).map((c) => ({ ...c, qty: Number(c.qty) })),
        areaPrices: form.areaPrices.filter((a) => String(a.area).trim()).map((a) => ({ area: String(a.area).trim(), price: Number(a.price) || 0 })),
      };
      if (editingId) await menuService.updateMenuItem(editingId, payload);
      else {
        try {
          await menuService.createMenuItem(payload);
        } catch (err) {
          if (err.response?.data?.code !== 'SAME_NAME') throw err;
          if (!(await askBox({ title: 'This dish is already there', text: `${err.response.data.message} Better change that one, or give this dish another name.`, ok: 'Add it anyway', no: 'Go back' }))) return;
          await menuService.createMenuItem({ ...payload, sameName: true });
        }
      }
      say(`${form.name} saved`);
      setFormOpen(false);
      await loadItems();
    } catch (err) {
      // Surface the server's reason ("subgroup for mains/veg must be one of…")
      // instead of silently closing and losing the admin's input.
      setFormError(apiMessage(err, 'Could not save this dish. Check the internet and try again.'));
    } finally {
      setSaving(false);
    }
  }

  const handleToggle = (id) =>
    run(async () => {
      const updated = await menuService.toggleAvailability(id);
      setItems((prev) => prev.map((i) => (i._id === id ? { ...i, isAvailable: updated.isAvailable } : i)));
      say(updated.isAvailable ? `${updated.name} is on the menu again` : `${updated.name} is marked sold out`);
    }, 'Could not change this dish.', id);

  const handleDelete = (id) =>
    run(async () => {
      await menuService.deleteMenuItem(id);
      setItems((prev) => prev.filter((i) => i._id !== id));
    }, 'Could not delete this dish.', id, 'Dish deleted');

  const formProps = { mode: editingId ? 'edit' : 'add', id: editingId, menu: items, form, ingredients, onChange: setForm, onCancel: () => setFormOpen(false), onSave: handleSave, onUploading: setUploading, saving: saving || uploading, error: formError };

  const categoryBox = categories && (
    <Categories
      items={items}
      onClose={() => {
        setCategories(false);
        loadItems(); // every dish shows its category's name
      }}
    />
  );
  const happyBox = happy && <HappyHour onClose={() => setHappy(false)} />;
  const problems = (
    <>
      {problem}
      {formOpen && noStock && <Problem onRetry={loadIngredients}>Could not load the ingredients, so the recipe can't be changed now. The saved recipe is safe.</Problem>}
    </>
  );
  if (failed && !formOpen) return <Problem onRetry={loadItems}>Could not load the menu. Check the internet and try again.</Problem>;

  if (isNew)
    return (
      <>
        {problems}
        {categoryBox}
        {happyBox}
        {formOpen ? <DishTmc {...formProps} /> : <MenuTmc key={String(categories)} onCategories={() => setCategories(true)} onHappy={() => setHappy(true)} onCombo={openCombo} items={items} loading={loading} busy={busy} onAdd={openAddForm} onEdit={openEditForm} onToggle={handleToggle} onDelete={handleDelete} />}
      </>
    );

  return (
    <div>
      {problem}
      <ClassicHead title="Menu items" sub={`${items.length} items · ${items.filter((i) => i.isAvailable).length} available`} action="+ Add item" onAction={openAddForm} />
      {categoryBox}
      {happyBox}
      <div style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Btn onClick={() => setCategories(true)}>Food categories</Btn>
        <Btn onClick={() => setHappy(true)}>Happy hour</Btn>
        <Btn onClick={openCombo}>+ Add combo</Btn>
      </div>

      {loading ? (
        <div style={{ color: 'var(--muted, #6B7280)', fontSize: 'var(--fs-14, 14px)' }}>Loading menu…</div>
      ) : (
        <MenuItemTable items={items} busy={busy} onToggle={handleToggle} onEdit={openEditForm} onDelete={handleDelete} />
      )}

      {formOpen && <MenuItemForm {...formProps} />}
    </div>
  );
}
