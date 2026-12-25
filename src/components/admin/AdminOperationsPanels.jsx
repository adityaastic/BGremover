'use client';

import { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Image as ImageIcon,
  MessageSquare,
  Users,
  DollarSign,
  ExternalLink,
  Trash2,
  RefreshCw,
  FileImage,
} from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

const ORDER_STATUSES = ['new', 'quoted', 'in_production', 'qa_review', 'completed', 'cancelled'];
const TRIAL_STATUSES = ['pending', 'in_progress', 'qa_review', 'delivered', 'archived'];
const ENQUIRY_STATUSES = ['new', 'contacted', 'scheduled', 'resolved', 'spam'];

export function OverviewPanel() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/overview');
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading || !data) {
    return <div className="p-8 text-sm text-text-secondary">Loading dashboard metrics...</div>;
  }

  const k = data.kpis;
  const cards = [
    { label: 'Estimated Revenue', value: `$${k.estimatedRevenue}`, icon: DollarSign, color: 'text-accent' },
    { label: 'Total Orders', value: k.totalOrders, sub: `${k.totalOrderedImages} images`, icon: ShoppingBag, color: 'text-warm' },
    { label: 'Free Trials', value: k.totalTrials, sub: `${k.uploadsCount} uploaded files`, icon: ImageIcon, color: 'text-blue' },
    { label: 'Enquiries & Demos', value: k.totalEnquiries, icon: MessageSquare, color: 'text-purple' },
    { label: 'Customers', value: k.totalCustomers, icon: Users, color: 'text-accent' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display font-bold text-2xl text-text-primary">Studio Overview</h2>
          <p className="text-xs text-text-secondary">Real-time operational snapshot from MongoDB</p>
        </div>
        <button type="button" onClick={load} className="btn-outline py-2 px-3.5 text-xs">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="digi-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase text-text-muted">{c.label}</span>
                <Icon className={`w-4 h-4 ${c.color}`} />
              </div>
              <p className="font-display font-bold text-2xl text-text-primary mt-2">{c.value}</p>
              {c.sub ? <p className="text-[11px] font-mono text-text-muted mt-1">{c.sub}</p> : null}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="digi-card p-5 space-y-3">
          <h3 className="font-display font-bold text-base text-text-primary">Recent Orders</h3>
          <div className="divide-y divide-slate-400/10 text-xs">
            {(data.recentOrders || []).map((o) => (
              <div key={o._id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-mono font-semibold text-accent">{o.orderNumber}</p>
                  <p className="text-text-secondary">
                    {o.customerSnapshot?.name} · {o.totalImages} imgs
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono font-bold text-warm">${o.estimatedTotal}</p>
                  <span className="px-2 py-0.5 rounded bg-bg-surface text-[10px] uppercase font-mono text-text-secondary">
                    {o.status}
                  </span>
                </div>
              </div>
            ))}
            {!data.recentOrders?.length ? (
              <p className="py-4 text-text-muted">No orders yet.</p>
            ) : null}
          </div>
        </div>

        <div className="digi-card p-5 space-y-3">
          <h3 className="font-display font-bold text-base text-text-primary">Recent Free Trials</h3>
          <div className="divide-y divide-slate-400/10 text-xs">
            {(data.recentTrials || []).map((t) => (
              <div key={t._id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-mono font-semibold text-blue">{t.trialNumber}</p>
                  <p className="text-text-secondary">
                    {t.customerName} ({t.email})
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-text-muted">
                    {t.uploadedFiles?.length || 0} files · {t.pastedLinks?.length || 0} links
                  </p>
                  <span className="px-2 py-0.5 rounded bg-bg-surface text-[10px] uppercase font-mono text-accent">
                    {t.status}
                  </span>
                </div>
              </div>
            ))}
            {!data.recentTrials?.length ? (
              <p className="py-4 text-text-muted">No trial requests yet.</p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function OrdersPanel() {
  const { toast } = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);

  const load = async () => {
    setLoading(true);
    const res = await fetch('/api/admin/orders');
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const updateOrder = async (id, patch) => {
    const res = await fetch(`/api/admin/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      toast({ title: 'Order updated' });
      load();
    } else {
      const d = await res.json();
      toast({ title: 'Update failed', description: d.error, type: 'error' });
    }
  };

  const deleteOrder = async (id) => {
    const res = await fetch(`/api/admin/orders/${id}`, { method: 'DELETE' });
    if (res.ok) {
      toast({ title: 'Order deleted' });
      load();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-bold text-2xl text-text-primary">
          Orders ({orders.length})
        </h2>
        <button type="button" onClick={load} className="btn-outline py-2 px-3 text-xs">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-text-secondary">Loading orders...</p>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const expanded = expandedId === order._id;
            return (
              <div key={order._id} className="digi-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-bold text-accent">{order.orderNumber}</span>
                      <span className="text-xs text-text-muted">
                        {new Date(order.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm text-text-primary font-medium mt-0.5">
                      {order.customerSnapshot?.name} ·{' '}
                      <span className="text-text-secondary">{order.customerSnapshot?.email}</span>
                      {order.customerSnapshot?.company ? ` (${order.customerSnapshot.company})` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-sm font-bold text-warm">
                      ${order.estimatedTotal} ({order.totalImages} imgs)
                    </span>
                    <select
                      aria-label={`Status for ${order.orderNumber}`}
                      value={order.status}
                      onChange={(e) => updateOrder(order._id, { status: e.target.value })}
                      className="bg-bg-surface border border-slate-400/20 rounded-lg px-2.5 py-1.5 text-xs font-mono text-text-primary"
                    >
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : order._id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-400/20 text-xs text-text-secondary hover:text-accent"
                    >
                      {expanded ? 'Hide details' : 'View details'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteOrder(order._id)}
                      aria-label="Delete order"
                      className="p-1.5 text-text-muted hover:text-coral"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {expanded ? (
                  <div className="pt-4 border-t border-slate-400/10 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="bg-bg-surface/60 rounded-xl p-4 space-y-2">
                      <p className="font-mono uppercase text-accent">Line Items</p>
                      {(order.items || []).map((it) => (
                        <div key={it._id} className="flex justify-between text-text-secondary">
                          <span>
                            {it.serviceName} × {it.quantity} (@ ${it.unitPrice})
                          </span>
                          <span className="font-mono text-text-primary">${it.lineTotal}</span>
                        </div>
                      ))}
                      {order.imageLinks?.length ? (
                        <div className="pt-2 border-t border-slate-400/10">
                          <p className="font-mono uppercase text-text-muted mb-1">Image Links</p>
                          {order.imageLinks.map((u, i) => (
                            <a
                              key={i}
                              href={u}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 text-blue hover:underline truncate"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" /> {u}
                            </a>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="bg-bg-surface/60 rounded-xl p-4 space-y-1.5 text-text-secondary">
                      <p className="font-mono uppercase text-accent">Output Specifications</p>
                      <p>
                        Size: {order.specifications?.widthPx || '—'} ×{' '}
                        {order.specifications?.heightPx || '—'} ({order.specifications?.presetSize})
                      </p>
                      <p>
                        Format &amp; DPI: {order.specifications?.outputFormat} ·{' '}
                        {order.specifications?.dpi}
                      </p>
                      <p>
                        Color &amp; BG: {order.specifications?.colorSpace} ·{' '}
                        {order.specifications?.backgroundType} ({order.specifications?.backgroundHex})
                      </p>
                      <p>Free extras: {(order.specifications?.freeExtras || []).join(', ')}</p>
                      {order.customerSnapshot?.specialInstructions ? (
                        <p className="pt-1 text-text-primary">
                          Notes: {order.customerSnapshot.specialInstructions}
                        </p>
                      ) : null}
                      {order.referenceFiles?.length ? (
                        <div className="pt-2">
                          <p className="font-mono uppercase text-text-muted mb-1">Reference Files</p>
                          {order.referenceFiles.map((rf) => (
                            <a
                              key={rf._id}
                              href={rf.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-accent hover:underline mr-3"
                            >
                              <FileImage className="w-3.5 h-3.5" /> {rf.originalName}
                            </a>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TrialsPanel() {
  const { toast } = useToast();
  const [trials, setTrials] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const res = await fetch('/api/admin/trials');
    if (res.ok) {
      const data = await res.json();
      setTrials(data.trials || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const updateTrial = async (id, patch) => {
    const res = await fetch(`/api/admin/trials/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      toast({ title: 'Trial status updated' });
      load();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-bold text-2xl text-text-primary">
          Free Trial Requests ({trials.length})
        </h2>
        <button type="button" onClick={load} className="btn-outline py-2 px-3 text-xs">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-text-secondary">Loading trials...</p>
      ) : (
        <div className="space-y-4">
          {trials.map((t) => (
            <div key={t._id} className="digi-card p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-blue">{t.trialNumber}</span>
                    <span className="text-xs text-text-muted">{t.serviceInterest}</span>
                    <span className="text-xs text-text-muted">
                      · {new Date(t.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-text-primary mt-1">
                    {t.customerName}{' '}
                    <span className="text-text-secondary font-normal">({t.email})</span>
                  </p>
                  {t.instructions ? (
                    <p className="text-xs text-text-secondary mt-1.5 bg-bg-surface/70 rounded-lg p-2.5">
                      {t.instructions}
                    </p>
                  ) : null}
                </div>

                <select
                  aria-label={`Trial status for ${t.trialNumber}`}
                  value={t.status}
                  onChange={(e) => updateTrial(t._id, { status: e.target.value })}
                  className="bg-bg-surface border border-slate-400/20 rounded-lg px-3 py-1.5 text-xs font-mono text-text-primary"
                >
                  {TRIAL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              {/* Uploaded Images Preview Gallery */}
              {t.uploadedFiles?.length > 0 ? (
                <div>
                  <p className="text-[11px] font-mono uppercase text-accent mb-2">
                    Uploaded Sample Images ({t.uploadedFiles.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {t.uploadedFiles.map((file) => (
                      <a
                        key={file._id}
                        href={file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 p-2.5 rounded-xl bg-bg-surface border border-slate-400/15 hover:border-accent/40 transition-colors"
                      >
                        {/^image\/(jpeg|png|webp|gif)/.test(file.mimeType || '') ? (
                          <img
                            src={file.url}
                            alt={file.originalName}
                            className="w-12 h-12 rounded-lg object-cover shrink-0"
                          />
                        ) : (
                          <FileImage className="w-8 h-8 text-accent shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-text-primary truncate">
                            {file.originalName}
                          </p>
                          <p className="text-[10px] font-mono text-text-muted">
                            {(file.sizeBytes / 1024).toFixed(1)} KB · {file.storageProvider}
                          </p>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}

              {t.pastedLinks?.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-[11px] font-mono uppercase text-text-muted">Pasted Links</p>
                  {t.pastedLinks.map((link, idx) => (
                    <a
                      key={idx}
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs text-blue hover:underline truncate"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" /> {link}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function EnquiriesPanel() {
  const { toast } = useToast();
  const [enquiries, setEnquiries] = useState([]);

  const load = async () => {
    const res = await fetch('/api/admin/enquiries');
    if (res.ok) {
      const data = await res.json();
      setEnquiries(data.enquiries || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (id, status) => {
    const res = await fetch(`/api/admin/enquiries/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast({ title: 'Enquiry updated' });
      load();
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="font-display font-bold text-2xl text-text-primary">
        Enquiries &amp; Demo Bookings ({enquiries.length})
      </h2>
      <div className="space-y-3">
        {enquiries.map((e) => (
          <div key={e._id} className="digi-card p-5 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-accent/15 text-accent text-[10px] font-mono uppercase">
                  {e.type}
                </span>
                {e.service ? <span className="text-xs text-warm font-mono">{e.service}</span> : null}
                <span className="text-xs text-text-muted">
                  {new Date(e.createdAt).toLocaleString()}
                </span>
              </div>
              <p className="text-sm font-semibold text-text-primary">
                {e.name} · <span className="text-text-secondary font-normal">{e.email}</span>
                {e.company ? ` (${e.company})` : ''}
              </p>
              {e.preferredDate ? (
                <p className="text-xs font-mono text-blue">
                  Preferred Demo Slot: {e.preferredDate} @ {e.preferredTime}
                </p>
              ) : null}
              {e.message ? <p className="text-xs text-text-secondary pt-1">{e.message}</p> : null}
            </div>
            <select
              value={e.status}
              onChange={(ev) => updateStatus(e._id, ev.target.value)}
              className="bg-bg-surface border border-slate-400/20 rounded-lg px-3 py-1.5 text-xs font-mono text-text-primary"
            >
              {ENQUIRY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CustomersPanel() {
  const [customers, setCustomers] = useState([]);

  useEffect(() => {
    fetch('/api/admin/customers')
      .then((r) => (r.ok ? r.json() : { customers: [] }))
      .then((d) => setCustomers(d.customers || []));
  }, []);

  return (
    <div className="space-y-4">
      <h2 className="font-display font-bold text-2xl text-text-primary">
        Customers CRM ({customers.length})
      </h2>
      <div className="rounded-2xl bg-bg-card border border-slate-400/15 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-slate-400/15 bg-bg-surface/70 text-[11px] font-mono uppercase text-text-muted">
              <th className="py-3 px-4">Customer</th>
              <th className="py-3 px-4">Company</th>
              <th className="py-3 px-4">Orders</th>
              <th className="py-3 px-4">Trials</th>
              <th className="py-3 px-4">Enquiries</th>
              <th className="py-3 px-4">Est. LTV</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-400/10 text-sm">
            {customers.map((c) => (
              <tr key={c._id} className="hover:bg-bg-surface/40">
                <td className="py-3 px-4">
                  <p className="font-semibold text-text-primary">{c.name}</p>
                  <p className="text-xs text-text-muted">{c.email}</p>
                </td>
                <td className="py-3 px-4 text-text-secondary">{c.company || '—'}</td>
                <td className="py-3 px-4 font-mono">{c.totalOrders}</td>
                <td className="py-3 px-4 font-mono">{c.totalTrials}</td>
                <td className="py-3 px-4 font-mono">{c.totalEnquiries}</td>
                <td className="py-3 px-4 font-mono font-bold text-accent">
                  ${c.estimatedLifetimeValue}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
