import { useEffect, useState } from 'react';
import menuService from '../../services/menuService';
import { MenuItemTable } from '../../components/admin/MenuItemTable';
import { MenuItemForm } from '../../components/admin/MenuItemForm';
import { ClassicHead } from '../../components/admin/Classic';
import ingredientService from '../../services/ingredientService';
import { useIsNew } from '../../hooks/useLook';
import { MenuTmc } from './MenuTmc';
import { DishTmc } from './DishTmc';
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
  isVeg: true,
  stock: '',
  recipe: [],
  variants: [],
  addons: [],
  areaPrices: [],
  station: '',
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

  const [ingredients, setIngredients] = useState([]);

  useEffect(() => {
    loadItems();
    ingredientService.getAll().then(setIngredients).catch(() => {});
  }, []);

  function loadItems() {
    setLoading(true);
    return menuService
      .getAllMenuItems()
      .then(setItems)
      .finally(() => setLoading(false));
  }

  function openForm(dish, id) {
    setForm(dish);
    setEditingId(id);
    setFormError('');
    setFormOpen(true);
  }
  const openAddForm = () => openForm(EMPTY_FORM, null);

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
      isVeg: item.isVeg,
      stock: item.stock ?? '',
      recipe: (item.recipe || []).map((r) => ({ ingredient: String(r.ingredient), qty: r.qty })),
      variants: item.variants || [],
      addons: item.addons || [],
      areaPrices: item.areaPrices || [],
      station: item.station || '',
    };
    openForm(dish, item._id);
  }

  async function handleSave() {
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
        areaPrices: form.areaPrices.filter((a) => String(a.area).trim()).map((a) => ({ area: String(a.area).trim(), price: Number(a.price) || 0 })),
      };
      if (editingId) await menuService.updateMenuItem(editingId, payload);
      else await menuService.createMenuItem(payload);
      setFormOpen(false);
      await loadItems();
    } catch (err) {
      // Surface the server's reason ("subgroup for mains/veg must be one of…")
      // instead of silently closing and losing the admin's input.
      setFormError(apiMessage(err, 'Could not save this item. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(id) {
    const updated = await menuService.toggleAvailability(id);
    setItems((prev) => prev.map((i) => (i._id === id ? updated : i)));
  }

  async function handleDelete(id) {
    await menuService.deleteMenuItem(id);
    setItems((prev) => prev.filter((i) => i._id !== id));
  }

  const formProps = { mode: editingId ? 'edit' : 'add', form, ingredients, onChange: setForm, onCancel: () => setFormOpen(false), onSave: handleSave, saving, error: formError };

  if (isNew)
    return formOpen ? (
      <DishTmc {...formProps} />
    ) : (
      <MenuTmc items={items} loading={loading} onAdd={openAddForm} onEdit={openEditForm} onToggle={handleToggle} onDelete={handleDelete} />
    );

  return (
    <div>
      <ClassicHead title="Menu items" sub={`${items.length} items · ${items.filter((i) => i.isAvailable).length} available`} action="+ Add item" onAction={openAddForm} />

      {loading ? (
        <div style={{ color: 'var(--muted, #6B7280)', fontSize: 'var(--fs-14, 14px)' }}>Loading menu…</div>
      ) : (
        <MenuItemTable items={items} onToggle={handleToggle} onEdit={openEditForm} onDelete={handleDelete} />
      )}

      {formOpen && <MenuItemForm {...formProps} />}
    </div>
  );
}
