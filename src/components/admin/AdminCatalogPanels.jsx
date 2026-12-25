'use client';

import { useEffect, useState } from 'react';
import { Plus, Save, Trash2, Shield } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

export function PricingManagerPanel() {
  const { toast } = useToast();
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [newItem, setNewItem] = useState({
    categoryId: '',
    name: '',
    description: '',
    unitPrice: '0.50',
  });
  const [newCatName, setNewCatName] = useState('');

  const load = async () => {
    const res = await fetch('/api/admin/pricing');
    if (res.ok) {
      const data = await res.json();
      setCategories(data.categories || []);
      setItems(data.items || []);
      if (data.categories?.[0]?._id && !newItem.categoryId) {
        setNewItem((prev) => ({ ...prev, categoryId: data.categories[0]._id }));
      }
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUpdatePrice = async (id, patch) => {
    const res = await fetch(`/api/admin/pricing/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      toast({ title: 'Pricing saved', description: 'Live /pricing-order updated immediately.' });
      load();
    } else {
      const d = await res.json();
      toast({ title: 'Error', description: d.error, type: 'error' });
    }
  };

  const handleCreateItem = async (e) => {
    e.preventDefault();
    const res = await fetch('/api/admin/pricing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newItem),
    });
    if (res.ok) {
      toast({ title: 'Pricing service added' });
      setNewItem({ ...newItem, name: '', description: '', unitPrice: '0.50' });
      load();
    } else {
      const d = await res.json();
      toast({ title: 'Error', description: d.error, type: 'error' });
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await fetch('/api/admin/content?resource=categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newCatName.trim(), shortName: newCatName.trim() }),
    });
    if (res.ok) {
      toast({ title: 'Category created' });
      setNewCatName('');
      load();
    }
  };

  const handleDelete = async (id) => {
    const res = await fetch(`/api/admin/pricing/${id}`, { method: 'DELETE' });
    if (res.ok) {
      toast({ title: 'Pricing item removed' });
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-2xl text-text-primary">
          Service Pricing &amp; Categories
        </h2>
        <p className="text-xs text-text-secondary">
          Changes here update the live Pricing &amp; Order Builder immediately with decimal-safe
          USD storage.
        </p>
      </div>

      {/* Add new pricing item & category */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-4">
        <form onSubmit={handleCreateItem} className="digi-card p-5 space-y-3">
          <h3 className="font-display font-bold text-sm text-accent uppercase font-mono">
            Add Pricing Line Item
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={newItem.categoryId}
              onChange={(e) => setNewItem({ ...newItem, categoryId: e.target.value })}
              className="digi-input text-sm"
            >
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Service name (e.g. 360° Spin Retouch)"
              value={newItem.name}
              onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
              className="digi-input text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-3">
            <input
              required
              placeholder="Short description"
              value={newItem.description}
              onChange={(e) => setNewItem({ ...newItem, description: e.target.value })}
              className="digi-input text-sm"
            />
            <input
              required
              type="number"
              step="0.01"
              min="0.01"
              value={newItem.unitPrice}
              onChange={(e) => setNewItem({ ...newItem, unitPrice: e.target.value })}
              className="digi-input text-sm font-mono"
            />
            <button type="submit" className="btn-primary py-2.5 px-4 text-xs">
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>
        </form>

        <form onSubmit={handleCreateCategory} className="digi-card p-5 space-y-3">
          <h3 className="font-display font-bold text-sm text-accent uppercase font-mono">
            Add Service Category
          </h3>
          <input
            required
            placeholder="Category title"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            className="digi-input text-sm"
          />
          <button type="submit" className="btn-outline w-full py-2.5 text-xs">
            <Plus className="w-4 h-4" /> Create Category
          </button>
        </form>
      </div>

      {/* Editable Pricing Table */}
      <div className="rounded-2xl bg-bg-card border border-slate-400/15 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[720px]">
          <thead>
            <tr className="border-b border-slate-400/15 bg-bg-surface/70 text-[11px] font-mono uppercase text-text-muted">
              <th className="py-3 px-4">Service</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Unit Price (USD)</th>
              <th className="py-3 px-4">Active</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-400/10 text-sm">
            {items.map((item) => (
              <PricingRow
                key={item._id}
                item={item}
                onSave={handleUpdatePrice}
                onDelete={handleDelete}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PricingRow({ item, onSave, onDelete }) {
  const [price, setPrice] = useState(item.unitPrice);
  const [active, setActive] = useState(item.isActive);

  return (
    <tr className="hover:bg-bg-surface/40">
      <td className="py-3 px-4">
        <p className="font-semibold text-text-primary">{item.name}</p>
        <p className="text-xs text-text-muted">{item.description}</p>
      </td>
      <td className="py-3 px-4 text-xs text-text-secondary">{item.categoryId?.name || '—'}</td>
      <td className="py-3 px-4">
        <input
          type="number"
          step="0.01"
          min="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          data-testid={`price-input-${item.slug}`}
          className="w-24 bg-bg-surface border border-slate-400/20 rounded-lg px-2.5 py-1.5 font-mono text-sm text-warm"
        />
      </td>
      <td className="py-3 px-4">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
          className="w-4 h-4 accent-[#00D4AA]"
        />
      </td>
      <td className="py-3 px-4 text-right space-x-2">
        <button
          type="button"
          data-testid={`save-price-${item.slug}`}
          onClick={() => onSave(item._id, { unitPrice: price, isActive: active })}
          className="px-3 py-1.5 rounded-lg bg-accent/15 text-accent text-xs font-mono hover:bg-accent hover:text-[#06090F] inline-flex items-center gap-1"
        >
          <Save className="w-3.5 h-3.5" /> Save
        </button>
        <button
          type="button"
          onClick={() => onDelete(item._id)}
          className="p-1.5 text-text-muted hover:text-coral align-middle"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </td>
    </tr>
  );
}

export function ServicesManagerPanel() {
  const { toast } = useToast();
  const [services, setServices] = useState([]);

  const load = async () => {
    const res = await fetch('/api/admin/services');
    if (res.ok) {
      const data = await res.json();
      setServices(data.services || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveService = async (id, patch) => {
    const res = await fetch(`/api/admin/services/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      toast({ title: 'Service page updated' });
      load();
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="font-display font-bold text-2xl text-text-primary">
        Service Detail Pages ({services.length})
      </h2>
      <div className="space-y-3">
        {services.map((svc) => (
          <ServiceRow key={svc._id} svc={svc} onSave={saveService} />
        ))}
      </div>
    </div>
  );
}

function ServiceRow({ svc, onSave }) {
  const [title, setTitle] = useState(svc.title);
  const [price, setPrice] = useState(svc.startingPrice);
  const [metaTitle, setMetaTitle] = useState(svc.seo?.metaTitle || '');
  const [showHome, setShowHome] = useState(Boolean(svc.showOnHomepage));

  return (
    <div className="digi-card p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-xs text-accent">/{svc.slug}</span>
        <label className="inline-flex items-center gap-2 text-xs text-text-secondary">
          <input
            type="checkbox"
            checked={showHome}
            onChange={(e) => setShowHome(e.target.checked)}
            className="accent-[#00D4AA]"
          />
          Show on Homepage
        </label>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-[1fr_140px_1fr_auto] gap-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Service title"
          className="digi-input text-sm"
        />
        <input
          type="number"
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="digi-input text-sm font-mono"
        />
        <input
          value={metaTitle}
          onChange={(e) => setMetaTitle(e.target.value)}
          placeholder="SEO Meta Title"
          className="digi-input text-sm"
        />
        <button
          type="button"
          onClick={() =>
            onSave(svc._id, {
              title,
              startingPrice: price,
              showOnHomepage: showHome,
              seo: { ...svc.seo, metaTitle },
            })
          }
          className="btn-primary py-2 px-4 text-xs"
        >
          <Save className="w-3.5 h-3.5" /> Save
        </button>
      </div>
    </div>
  );
}

export function SettingsPanel() {
  const { toast } = useToast();
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/admin/settings')
      .then((r) => (r.ok ? r.json() : {}))
      .then((d) => setSettings(d.settings || null));
  }, []);

  if (!settings) return <p className="text-sm text-text-secondary">Loading settings...</p>;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      if (!res.ok) throw new Error('Failed to save settings');
      toast({
        title: 'Website Settings Saved',
        description: 'Homepage content, SEO defaults, and contact info updated live.',
      });
    } catch (err) {
      toast({ title: 'Save error', description: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display font-bold text-2xl text-text-primary">
          Website Settings, Homepage &amp; SEO
        </h2>
        <p className="text-xs text-text-secondary">
          Update global copy, contact channels, SLA banners, and SEO metadata without editing code.
        </p>
      </div>

      <div className="digi-card p-6 space-y-4">
        <h3 className="font-mono text-xs uppercase text-accent">Brand &amp; Contact</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-text-muted mb-1">Brand Name</label>
            <input
              value={settings.brandName || ''}
              onChange={(e) => setSettings({ ...settings, brandName: e.target.value })}
              className="digi-input text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">Contact Email</label>
            <input
              value={settings.contactEmail || ''}
              onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
              className="digi-input text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">WhatsApp Number</label>
            <input
              value={settings.whatsappNumber || ''}
              onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
              className="digi-input text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">Trustpilot Rating</label>
            <input
              value={settings.trustpilotRating || ''}
              onChange={(e) => setSettings({ ...settings, trustpilotRating: e.target.value })}
              className="digi-input text-sm font-mono"
            />
          </div>
        </div>
      </div>

      <div className="digi-card p-6 space-y-4">
        <h3 className="font-mono text-xs uppercase text-accent">Homepage Hero &amp; Banners</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-text-muted mb-1">Hero Badge</label>
            <input
              value={settings.homepage?.heroBadge || ''}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  homepage: { ...settings.homepage, heroBadge: e.target.value },
                })
              }
              className="digi-input text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">Hero Title Highlight</label>
            <input
              value={settings.homepage?.heroTitleHighlight || ''}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  homepage: { ...settings.homepage, heroTitleHighlight: e.target.value },
                })
              }
              className="digi-input text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs text-text-muted mb-1">Hero Subtitle</label>
          <textarea
            rows={2}
            value={settings.homepage?.heroSubtitle || ''}
            onChange={(e) =>
              setSettings({
                ...settings,
                homepage: { ...settings.homepage, heroSubtitle: e.target.value },
              })
            }
            className="digi-input text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-text-muted mb-1">Order SLA Notice</label>
          <textarea
            rows={2}
            value={settings.orderSlaNotice || ''}
            onChange={(e) => setSettings({ ...settings, orderSlaNotice: e.target.value })}
            className="digi-input text-sm"
          />
        </div>
      </div>

      <div className="digi-card p-6 space-y-4">
        <h3 className="font-mono text-xs uppercase text-accent">Global SEO Metadata</h3>
        <div>
          <label className="block text-xs text-text-muted mb-1">Default Meta Title</label>
          <input
            value={settings.seo?.defaultTitle || ''}
            onChange={(e) =>
              setSettings({ ...settings, seo: { ...settings.seo, defaultTitle: e.target.value } })
            }
            className="digi-input text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-text-muted mb-1">Default Meta Description</label>
          <textarea
            rows={2}
            value={settings.seo?.defaultDescription || ''}
            onChange={(e) =>
              setSettings({
                ...settings,
                seo: { ...settings.seo, defaultDescription: e.target.value },
              })
            }
            className="digi-input text-sm"
          />
        </div>
      </div>

      <button type="submit" disabled={saving} className="btn-primary">
        <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Website Settings'}
      </button>
    </form>
  );
}

export function AdminUsersPanel() {
  const { toast } = useToast();
  const [admins, setAdmins] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'editor' });

  const load = async () => {
    const res = await fetch('/api/admin/content?resource=admins');
    if (res.ok) {
      const data = await res.json();
      setAdmins(data.items || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createAdmin = async (e) => {
    e.preventDefault();
    const res = await fetch('/api/admin/content?resource=admins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      toast({ title: 'Admin user created' });
      setForm({ name: '', email: '', password: '', role: 'editor' });
      load();
    } else {
      const d = await res.json();
      toast({ title: 'Error', description: d.error, type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display font-bold text-2xl text-text-primary flex items-center gap-2">
        <Shield className="w-6 h-6 text-accent" /> Admin Users &amp; Role-Based Access
      </h2>

      <form onSubmit={createAdmin} className="digi-card p-5 grid grid-cols-1 sm:grid-cols-5 gap-3">
        <input
          required
          placeholder="Full name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="digi-input text-sm"
        />
        <input
          required
          type="email"
          placeholder="Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="digi-input text-sm"
        />
        <input
          required
          type="password"
          placeholder="Password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className="digi-input text-sm"
        />
        <select
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
          className="digi-input text-sm"
        >
          <option value="super_admin">super_admin</option>
          <option value="order_manager">order_manager</option>
          <option value="editor">editor</option>
        </select>
        <button type="submit" className="btn-primary py-2.5 text-xs">
          <Plus className="w-4 h-4" /> Add Admin
        </button>
      </form>

      <div className="space-y-2">
        {admins.map((a) => (
          <div key={a._id} className="digi-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-sm text-text-primary">{a.name}</p>
              <p className="text-xs text-text-muted">{a.email}</p>
            </div>
            <span className="px-3 py-1 rounded-full bg-accent/15 text-accent text-xs font-mono">
              {a.role}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
