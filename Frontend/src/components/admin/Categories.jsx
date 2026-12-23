import { useState } from 'react';
import menuService from '../../services/menuService';
import { Problem } from '../Problem';
import { useAction } from '../../hooks/useAction';
import { getGroups, getSections, keepTaxonomy, useMenuTaxonomy } from '../../hooks/useMenuTaxonomy';
import { Btn, C, Field, Modal } from '../../pages/super/ui';

// The restaurant's own food categories: add, rename, delete. Built-in ones can be renamed too.
export function Categories({ items, onClose }) {
  const first = useMenuTaxonomy();
  const [saved, setSaved] = useState(null);
  const taxonomy = saved || first.taxonomy;
  const [form, setForm] = useState({ label: '', section: 'mains' });
  const { run, busy, problem } = useAction();

  const change = (action, failed) =>
    run(async () => {
      const next = await action();
      keepTaxonomy(next);
      setSaved(next);
    }, failed);

  async function add(e) {
    e.preventDefault();
    if (await change(() => menuService.saveCategory(form), `Could not add ${form.label}.`)) setForm({ ...form, label: '' });
  }
  function rename(section, g) {
    const label = window.prompt('New name for this category', g.label)?.trim();
    if (label && label !== g.label) change(() => menuService.saveCategory({ section, key: g.key, label }), `Could not rename ${g.label}.`);
  }
  function remove(section, g) {
    if (window.confirm(g.own ? `Delete the category ${g.label}?` : `Change the name back to ${g.was}?`)) change(() => menuService.deleteCategory(section, g.key), `Could not change ${g.label}.`);
  }

  return (
    <Modal title="Food categories" onClose={onClose} width={560}>
      {problem}
      {!taxonomy && (first.loading ? <div style={{ color: C.muted }}>Loading…</div> : <Problem>Could not load the categories. Close this and try again.</Problem>)}
      {taxonomy && (
        <>
          <form onSubmit={add} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ flex: '2 1 180px' }}><Field label="New category" placeholder="Pizza, Thali, Kids menu" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} required maxLength={40} /></div>
            <label style={{ flex: '1 1 130px', marginBottom: 14 }}>
              <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: C.body, marginBottom: 6 }}>Show it under</div>
              <select value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} style={{ width: '100%', minHeight: 44, padding: '0 10px', borderRadius: 10, border: `1.5px solid ${C.line}`, background: '#fff', font: 'inherit' }}>
                {getSections(taxonomy).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
            <Btn kind="primary" type="submit" disabled={busy()} style={{ minHeight: 44, marginBottom: 14 }}>Add</Btn>
          </form>
          {getSections(taxonomy).map((s) => (
            <section key={s.key} style={{ marginTop: 10 }}>
              <h3 style={{ margin: '0 0 4px', fontSize: 'var(--fs-14, 14px)', color: C.muted }}>{s.label}</h3>
              {getGroups(taxonomy, s.key).map((g) => {
                const dishes = items.filter((i) => i.section === s.key && i.group === g.key).length;
                return (
                  <div key={g.key} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '8px 0', borderTop: `1px solid ${C.line}` }}>
                    <span style={{ flex: '1 1 150px', color: C.ink, fontWeight: 600 }}>
                      {g.label} <span style={{ color: C.muted, fontWeight: 400 }}>{dishes} {dishes === 1 ? 'dish' : 'dishes'}{g.was ? `, was ${g.was}` : ''}</span>
                    </span>
                    <Btn disabled={busy()} onClick={() => rename(s.key, g)}>Rename</Btn>
                    {g.own && <Btn kind="danger" disabled={busy()} onClick={() => remove(s.key, g)}>Delete</Btn>}
                    {g.was && <Btn disabled={busy()} onClick={() => remove(s.key, g)}>Old name</Btn>}
                  </div>
                );
              })}
            </section>
          ))}
          <div style={{ color: C.muted, fontSize: 'var(--fs-12-5, 12.5px)', marginTop: 12 }}>To put a dish in a category, edit the dish and pick it as the Group.</div>
        </>
      )}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}><Btn onClick={onClose}>Close</Btn></div>
    </Modal>
  );
}
