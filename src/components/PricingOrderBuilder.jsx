'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  Check,
  Minus,
  X,
  ArrowRight,
  ArrowLeft,
  Gift,
  Ruler,
  FileBox,
  Palette,
  UploadCloud,
  Link2,
  ClipboardList,
  Clock,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Package,
  Car,
  Scissors,
  Sparkles,
  Home,
  Layers,
} from 'lucide-react';
import { computeOrderTotals, formatUSD } from '@/lib/money';
import { extractValidLinks } from '@/lib/validators';
import { useToast } from './ToastProvider';

const STEPS = [
  { num: 1, label: 'Select services' },
  { num: 2, label: 'Configure order' },
  { num: 3, label: 'Specifications' },
  { num: 4, label: 'Add image links' },
  { num: 5, label: 'Review & send' },
];

const FREE_EXTRAS = [
  'Cropping & alignment',
  'Image resizing to specs',
  'Color space conversion (sRGB/CMYK)',
  'DPI adjustment',
  'Format conversion (JPG/PNG/TIFF/PSD)',
];

const SIZE_PRESETS = [
  { label: 'Custom size...', w: '', h: '' },
  { label: 'Amazon - 2000 × 2000px', w: '2000', h: '2000' },
  { label: 'eBay - 1600 × 1600px', w: '1600', h: '1600' },
  { label: 'Shopify - 2048 × 2048px', w: '2048', h: '2048' },
  { label: 'General e-commerce - 1000 × 1000px', w: '1000', h: '1000' },
  { label: 'Thumbnail - 800 × 800px', w: '800', h: '800' },
  { label: 'Print-ready - 3000 × 3000px', w: '3000', h: '3000' },
];

const ICON_MAP = { Package, Car, Scissors, Sparkles, Home, Layers };

function detectLinkSource(url) {
  const lower = url.toLowerCase();
  if (lower.includes('drive.google.com')) return 'Google Drive';
  if (lower.includes('dropbox.com')) return 'Dropbox';
  if (lower.includes('wetransfer.com') || lower.includes('we.tl')) return 'WeTransfer';
  if (lower.startsWith('ftp://')) return 'FTP';
  return 'Direct Link';
}

export default function PricingOrderBuilder({ categories = [], slaNotice = '' }) {
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [selectedMap, setSelectedMap] = useState({}); // pricingId -> { item, categoryName, quantity }
  const [bulkQty, setBulkQty] = useState('10');

  const [specs, setSpecs] = useState({
    freeExtras: ['Cropping & alignment', 'Image resizing to specs'],
    presetSize: 'Custom size...',
    widthPx: '',
    heightPx: '',
    dpi: '72 DPI (web / screen)',
    outputFormat: 'JPG (high quality)',
    maxFileSize: 'No limit',
    colorSpace: 'sRGB (standard web)',
    backgroundType: 'White (#FFFFFF)',
    backgroundHex: '#FFFFFF',
    additionalNotes: '',
  });

  const [refFiles, setRefFiles] = useState([]);
  const [uploadingRef, setUploadingRef] = useState(false);
  const [linksText, setLinksText] = useState('');

  const [customer, setCustomer] = useState({
    name: '',
    email: '',
    company: '',
    phone: '',
    specialInstructions: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `ord_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  // Hydrate saved draft from sessionStorage
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('digi5_order_draft_v1');
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.specs) setSpecs((prev) => ({ ...prev, ...saved.specs }));
      if (typeof saved.linksText === 'string') setLinksText(saved.linksText);
      if (saved.customer) setCustomer((prev) => ({ ...prev, ...saved.customer }));
    } catch {}
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        'digi5_order_draft_v1',
        JSON.stringify({ specs, linksText, customer })
      );
    } catch {}
  }, [specs, linksText, customer]);

  const selectedEntries = useMemo(() => Object.values(selectedMap), [selectedMap]);

  const orderTotals = useMemo(
    () =>
      computeOrderTotals(
        selectedEntries.map((entry) => ({
          pricingId: entry.item._id,
          serviceName: entry.item.name,
          categoryName: entry.categoryName,
          unitPrice: entry.item.unitPrice,
          quantity: entry.quantity,
        }))
      ),
    [selectedEntries]
  );

  const detectedLinks = useMemo(() => extractValidLinks(linksText), [linksText]);

  const toggleService = (item, categoryName) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[item._id]) {
        delete next[item._id];
      } else {
        next[item._id] = {
          item,
          categoryName,
          quantity: item.defaultQuantity || 10,
        };
      }
      return next;
    });
  };

  const updateQty = (pricingId, newQty) => {
    const qty = Math.max(1, Math.min(1000000, Math.floor(Number(newQty) || 1)));
    setSelectedMap((prev) => {
      if (!prev[pricingId]) return prev;
      return {
        ...prev,
        [pricingId]: { ...prev[pricingId], quantity: qty },
      };
    });
  };

  const removeItem = (pricingId) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      delete next[pricingId];
      return next;
    });
  };

  const applyBulkQuantity = () => {
    const qty = Math.max(1, Math.min(1000000, Math.floor(Number(bulkQty) || 1)));
    setSelectedMap((prev) => {
      const next = {};
      for (const [id, entry] of Object.entries(prev)) {
        next[id] = { ...entry, quantity: qty };
      }
      return next;
    });
    toast({
      title: 'Quantities updated',
      description: `Set all ${selectedEntries.length} selected service(s) to ${qty} images.`,
    });
  };

  const toggleFreeExtra = (label) => {
    setSpecs((prev) => {
      const exists = prev.freeExtras.includes(label);
      return {
        ...prev,
        freeExtras: exists
          ? prev.freeExtras.filter((e) => e !== label)
          : [...prev.freeExtras, label],
      };
    });
  };

  const handlePresetChange = (presetLabel) => {
    const found = SIZE_PRESETS.find((p) => p.label === presetLabel);
    setSpecs((prev) => ({
      ...prev,
      presetSize: presetLabel,
      widthPx: found?.w ?? prev.widthPx,
      heightPx: found?.h ?? prev.heightPx,
    }));
  };

  const handleRefFileUpload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploadingRef(true);
    try {
      const fd = new FormData();
      fd.append('kind', 'reference');
      files.forEach((f) => fd.append('files', f));
      const res = await fetch('/api/uploads', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reference file upload failed.');
      setRefFiles((prev) => [...prev, ...(data.files || [])]);
      toast({
        title: 'Reference file(s) uploaded',
        description: `${data.files.length} file(s) attached to your order.`,
      });
    } catch (err) {
      toast({ title: 'Upload error', description: err.message, type: 'error' });
    } finally {
      setUploadingRef(false);
    }
  };

  const goToStep = (target) => {
    if (target > 1 && selectedEntries.length === 0) {
      toast({
        title: 'Select a service first',
        description: 'Click + on at least one editing service to build your order.',
        type: 'info',
      });
      return;
    }
    setStep(target);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 140, behavior: 'smooth' });
    }
  };

  const handleSubmitOrder = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!customer.name.trim() || customer.name.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        idempotencyKey,
        items: selectedEntries.map((entry) => ({
          pricingId: entry.item._id,
          quantity: entry.quantity,
        })),
        specifications: specs,
        imageLinks: detectedLinks,
        referenceFileIds: refFiles.map((f) => f.id),
        customer,
      };

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order submission failed.');

      setConfirmedOrder(data.order);
      try {
        sessionStorage.removeItem('digi5_order_draft_v1');
      } catch {}
      toast({
        title: `Order ${data.order.orderNumber} received!`,
        description: 'Our production manager will confirm your order shortly.',
      });
    } catch (err) {
      setFormError(err.message);
      toast({ title: 'Order failed', description: err.message, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto digi-card p-8 sm:p-10 text-center border-accent/40">
        <div className="w-16 h-16 mx-auto rounded-full bg-accent/15 border border-accent/40 flex items-center justify-center mb-5">
          <CheckCircle2 className="w-8 h-8 text-accent" />
        </div>
        <span className="pill-badge mb-3">Order Confirmed</span>
        <h2 className="font-display text-3xl font-bold text-text-primary">
          Thank you! Your custom order is queued.
        </h2>
        <p className="text-text-secondary mt-3 text-sm leading-relaxed">
          We received your order request and sent a confirmation summary to{' '}
          <strong className="text-accent">{customer.email}</strong>.
        </p>

        <div className="mt-6 rounded-2xl bg-bg-surface border border-slate-400/15 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
          <div>
            <p className="text-[11px] font-mono uppercase text-text-muted">Order Number</p>
            <p className="font-mono font-bold text-base text-accent mt-1">
              {confirmedOrder.orderNumber}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-mono uppercase text-text-muted">Total Images</p>
            <p className="font-display font-bold text-base text-text-primary mt-1">
              {confirmedOrder.totalImages}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-mono uppercase text-text-muted">Estimated Total</p>
            <p className="font-mono font-bold text-base text-warm mt-1">
              {formatUSD(confirmedOrder.estimatedTotal)}
            </p>
          </div>
        </div>

        <p className="text-xs text-text-muted mt-5 leading-relaxed">{slaNotice}</p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              setSelectedMap({});
              setStep(1);
              setIdempotencyKey(
                typeof crypto !== 'undefined' && crypto.randomUUID
                  ? crypto.randomUUID()
                  : `ord_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
              );
            }}
            className="btn-primary"
          >
            Build Another Order
          </button>
          <Link href="/" className="btn-outline">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* 5-Step Progress Bar */}
      <div className="max-w-3xl mx-auto mb-12">
        <div className="flex items-start justify-between relative">
          {STEPS.map((s, idx) => {
            const isCompleted = step > s.num;
            const isActive = step === s.num;
            const canClick = s.num === 1 || selectedEntries.length > 0;
            return (
              <div key={s.num} className="flex-1 flex flex-col items-center relative">
                {idx < STEPS.length - 1 ? (
                  <div
                    className={`hidden sm:block absolute top-5 left-1/2 w-full h-[2px] -z-0 ${
                      step > s.num ? 'bg-accent' : 'bg-slate-700/60'
                    }`}
                  />
                ) : null}
                <button
                  type="button"
                  disabled={!canClick}
                  onClick={() => goToStep(s.num)}
                  className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center font-mono text-sm font-semibold border transition-all ${
                    isCompleted
                      ? 'bg-accent text-[#06090F] border-accent'
                      : isActive
                      ? 'bg-[#0C1220] text-accent border-2 border-accent shadow-accent'
                      : 'bg-bg-card text-text-muted border-slate-700'
                  } ${canClick ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                >
                  {isCompleted ? <Check className="w-4 h-4 stroke-[3]" /> : s.num}
                </button>
                <span
                  className={`mt-2 text-[11px] sm:text-xs text-center font-medium leading-tight max-w-[80px] ${
                    isActive
                      ? 'text-accent'
                      : isCompleted
                      ? 'text-text-primary'
                      : 'text-text-muted'
                  }`}
                >
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* STEP 1: SELECT SERVICES */}
      {step === 1 ? (
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
                Choose your services
              </h2>
              <p className="text-sm text-text-secondary mt-1">
                Click <span className="text-accent font-mono">+</span> to add a service to your
                order. You&apos;ll set image quantities in the next step.
              </p>
            </div>
            {selectedEntries.length > 0 ? (
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="btn-primary py-3 px-5 text-sm self-start sm:self-auto"
              >
                Continue ({selectedEntries.length} selected) <ArrowRight className="w-4 h-4" />
              </button>
            ) : null}
          </div>

          <div className="space-y-8">
            {categories.map((cat) => {
              const Icon = ICON_MAP[cat.icon] || Layers;
              return (
                <div key={cat._id} className="space-y-3">
                  <div className="flex items-center gap-3 pl-3 border-l-[3px] border-accent">
                    <span className="w-8 h-8 rounded-lg bg-accent/10 border border-accent/25 flex items-center justify-center text-accent">
                      <Icon className="w-4 h-4" />
                    </span>
                    <h3 className="font-display text-lg font-bold text-accent">{cat.name}</h3>
                  </div>

                  <div className="rounded-2xl bg-bg-card border border-slate-400/12 overflow-hidden">
                    <div className="hidden sm:grid grid-cols-[1fr_140px_100px_72px] gap-4 px-6 py-3 bg-bg-surface/60 border-b border-slate-400/10 text-[11px] font-mono uppercase tracking-wider text-text-muted">
                      <span>Service</span>
                      <span>Starting price</span>
                      <span>Unit</span>
                      <span className="text-right">Add</span>
                    </div>

                    <div className="divide-y divide-slate-400/10">
                      {cat.items.map((item) => {
                        const isSelected = Boolean(selectedMap[item._id]);
                        return (
                          <div
                            key={item._id}
                            className={`grid grid-cols-1 sm:grid-cols-[1fr_140px_100px_72px] gap-3 sm:gap-4 items-center px-5 sm:px-6 py-4 transition-colors ${
                              isSelected ? 'bg-accent/[0.06]' : 'hover:bg-bg-surface/40'
                            }`}
                          >
                            <div>
                              <p className="font-display font-semibold text-sm sm:text-base text-text-primary">
                                {item.name}
                              </p>
                              <p className="text-xs text-text-secondary mt-0.5">
                                {item.description}
                              </p>
                            </div>
                            <div className="flex items-center justify-between sm:contents">
                              <span className="font-mono font-semibold text-sm sm:text-base text-warm">
                                {formatUSD(item.unitPrice)}
                              </span>
                              <span className="text-xs font-mono text-text-muted">
                                {item.unitLabel || '/ image'}
                              </span>
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  data-testid={`add-service-${item.slug}`}
                                  onClick={() => toggleService(item, cat.shortName || cat.name)}
                                  aria-label={`${isSelected ? 'Remove' : 'Add'} ${item.name}`}
                                  className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all ${
                                    isSelected
                                      ? 'bg-accent text-[#06090F] border-accent shadow-accent'
                                      : 'bg-bg-surface text-accent border-slate-400/20 hover:border-accent hover:bg-accent/10'
                                  }`}
                                >
                                  {isSelected ? (
                                    <Check className="w-5 h-5 stroke-[2.5]" />
                                  ) : (
                                    <Plus className="w-5 h-5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-400/10">
            <p className="text-sm text-text-secondary">
              {selectedEntries.length === 0
                ? 'Select at least one service to continue.'
                : `${selectedEntries.length} service(s) selected · Estimated base: ${formatUSD(
                    orderTotals.estimatedTotal
                  )}`}
            </p>
            <button
              type="button"
              data-testid="step1-continue"
              disabled={selectedEntries.length === 0}
              onClick={() => goToStep(2)}
              className="btn-primary w-full sm:w-auto"
            >
              Continue to order builder <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* STEP 2: CONFIGURE ORDER */}
      {step === 2 ? (
        <div className="space-y-6">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
              Configure your order
            </h2>
            <p className="text-sm text-text-secondary mt-1">
              Set the number of images for each selected service.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_0.9fr] gap-6 items-start">
            <div className="space-y-4">
              {/* Bulk quantity bar */}
              <div className="rounded-2xl bg-[#09181D] border border-accent/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-sm text-text-secondary">
                  <strong className="text-text-primary">
                    Set quantity for all services at once
                  </strong>{' '}
                  — enter a number and click Apply
                </p>
                <div className="flex items-center gap-2.5 shrink-0">
                  <input
                    id="applyAllQty"
                    type="number"
                    min="1"
                    max="1000000"
                    value={bulkQty}
                    onChange={(e) => setBulkQty(e.target.value)}
                    aria-label="Bulk quantity for all services"
                    className="w-24 bg-bg-surface border border-slate-400/20 rounded-xl px-3 py-2 text-center font-mono text-sm text-text-primary focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    data-testid="apply-all-qty"
                    onClick={applyBulkQuantity}
                    className="px-4 py-2.5 rounded-xl bg-accent hover:bg-[#14E5BC] text-[#06090F] font-display font-semibold text-sm transition-colors"
                  >
                    Apply to all
                  </button>
                </div>
              </div>

              {/* Selected line items */}
              {orderTotals.items.map((item) => (
                <div
                  key={item.pricingId}
                  className="digi-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-bold text-base text-text-primary">
                      {item.serviceName}
                    </p>
                    <p className="text-xs text-text-muted mt-0.5">{item.categoryName}</p>
                    <p className="font-mono text-xs text-warm mt-1">
                      {formatUSD(item.unitPrice)} / image
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="inline-flex items-center rounded-xl bg-bg-surface border border-slate-400/15 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => updateQty(item.pricingId, item.quantity - 1)}
                        aria-label={`Decrease quantity for ${item.serviceName}`}
                        className="w-9 h-9 flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-slate-800"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        max="1000000"
                        value={item.quantity}
                        onChange={(e) => updateQty(item.pricingId, e.target.value)}
                        aria-label={`Quantity for ${item.serviceName}`}
                        className="qty-val w-16 bg-transparent text-center font-mono text-sm text-text-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => updateQty(item.pricingId, item.quantity + 1)}
                        aria-label={`Increase quantity for ${item.serviceName}`}
                        className="w-9 h-9 flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-slate-800"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="font-mono font-bold text-base text-accent min-w-[78px] text-right">
                      {formatUSD(item.lineTotal)}
                    </span>

                    <button
                      type="button"
                      onClick={() => removeItem(item.pricingId)}
                      aria-label={`Remove ${item.serviceName}`}
                      className="w-9 h-9 rounded-lg border border-slate-400/15 text-text-muted hover:text-coral hover:border-coral/40 flex items-center justify-center transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

              {orderTotals.items.length === 0 ? (
                <div className="digi-card p-8 text-center">
                  <p className="text-text-secondary text-sm">
                    No services selected. Go back to add services to your order.
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="btn-outline mt-4 text-sm"
                  >
                    ← Back to services
                  </button>
                </div>
              ) : null}
            </div>

            {/* Sticky Live Order Summary */}
            <aside className="digi-card p-6 lg:sticky lg:top-28">
              <div className="flex items-center gap-2 font-display font-bold text-lg text-text-primary mb-4">
                <ClipboardList className="w-5 h-5 text-accent" /> Order summary
              </div>

              <div className="space-y-2.5 text-sm pb-4 border-b border-slate-400/10">
                {orderTotals.items.map((item) => (
                  <div key={item.pricingId} className="flex items-center justify-between gap-3">
                    <span className="text-text-secondary truncate">
                      {item.serviceName} × {item.quantity}
                    </span>
                    <span className="font-mono text-text-primary shrink-0">
                      {formatUSD(item.lineTotal)}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 text-xs text-text-muted">
                  <span>Total images</span>
                  <span className="font-mono text-text-primary font-semibold">
                    {orderTotals.totalImages}
                  </span>
                </div>
              </div>

              <div className="flex items-baseline justify-between pt-4">
                <span className="font-display font-semibold text-sm text-text-primary">
                  Estimated total
                </span>
                <span
                  data-testid="order-estimated-total"
                  className="font-mono font-bold text-2xl text-accent"
                >
                  {formatUSD(orderTotals.estimatedTotal)}
                </span>
              </div>

              <p className="text-[11px] font-mono text-text-muted mt-4 leading-relaxed">
                * Final pricing may vary based on complexity. Prices shown are starting rates.
                We&apos;ll confirm exact pricing after reviewing your images.
              </p>
            </aside>
          </div>

          <div className="pt-4 flex flex-col-reverse sm:flex-row items-center justify-between gap-4 border-t border-slate-400/10">
            <button type="button" onClick={() => goToStep(1)} className="btn-outline w-full sm:w-auto">
              <ArrowLeft className="w-4 h-4" /> Back to services
            </button>
            <button
              type="button"
              data-testid="step2-continue"
              disabled={orderTotals.items.length === 0}
              onClick={() => goToStep(3)}
              className="btn-primary w-full sm:w-auto"
            >
              Continue to specifications <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* STEP 3: OUTPUT SPECIFICATIONS */}
      {step === 3 ? (
        <div className="space-y-6">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
              Output specifications
            </h2>
            <p className="text-sm text-text-secondary mt-1">
              Tell us exactly how you need your images delivered. All standard adjustments below are
              included free.
            </p>
          </div>

          {/* Free with every order */}
          <div className="digi-card p-6">
            <div className="flex items-center gap-3 mb-2">
              <span className="w-9 h-9 rounded-xl bg-bg-surface border border-slate-400/15 flex items-center justify-center text-accent">
                <Gift className="w-4 h-4" />
              </span>
              <div>
                <h3 className="font-display font-bold text-base text-text-primary">
                  Free with every order
                </h3>
                <p className="text-xs text-text-muted">
                  These are included at no extra cost — check the ones you need.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
              {FREE_EXTRAS.map((label) => {
                const checked = specs.freeExtras.includes(label);
                return (
                  <label
                    key={label}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-accent/10 border-accent/40 text-text-primary'
                        : 'bg-bg-surface/60 border-slate-400/15 text-text-secondary hover:border-slate-400/30'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFreeExtra(label)}
                      className="w-4 h-4 accent-[#00D4AA] rounded"
                    />
                    <span className="text-sm">{label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Output image size */}
            <div className="digi-card p-6 space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-bg-surface border border-slate-400/15 flex items-center justify-center text-accent">
                  <Ruler className="w-4 h-4" />
                </span>
                <h3 className="font-display font-bold text-base text-text-primary">
                  Output image size
                </h3>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-text-muted mb-1.5">
                  Preset sizes
                </label>
                <select
                  id="specPreset"
                  value={specs.presetSize}
                  onChange={(e) => handlePresetChange(e.target.value)}
                  className="digi-input"
                >
                  {SIZE_PRESETS.map((p) => (
                    <option key={p.label} value={p.label}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-text-muted mb-1.5">
                    Width (px)
                  </label>
                  <input
                    id="specWidth"
                    type="text"
                    placeholder="e.g. 2000"
                    value={specs.widthPx}
                    onChange={(e) => setSpecs({ ...specs, widthPx: e.target.value })}
                    className="digi-input"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-text-muted mb-1.5">
                    Height (px)
                  </label>
                  <input
                    id="specHeight"
                    type="text"
                    placeholder="e.g. 2000"
                    value={specs.heightPx}
                    onChange={(e) => setSpecs({ ...specs, heightPx: e.target.value })}
                    className="digi-input"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-text-muted mb-1.5">
                  DPI / Resolution
                </label>
                <select
                  id="specDpi"
                  value={specs.dpi}
                  onChange={(e) => setSpecs({ ...specs, dpi: e.target.value })}
                  className="digi-input"
                >
                  <option>72 DPI (web / screen)</option>
                  <option>150 DPI (standard)</option>
                  <option>300 DPI (print-ready)</option>
                  <option>Other - specify in notes</option>
                </select>
              </div>
            </div>

            {/* File requirements */}
            <div className="digi-card p-6 space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-bg-surface border border-slate-400/15 flex items-center justify-center text-accent">
                  <FileBox className="w-4 h-4" />
                </span>
                <h3 className="font-display font-bold text-base text-text-primary">
                  File requirements
                </h3>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-text-muted mb-1.5">
                  Output format
                </label>
                <select
                  id="specFormat"
                  value={specs.outputFormat}
                  onChange={(e) => setSpecs({ ...specs, outputFormat: e.target.value })}
                  className="digi-input"
                >
                  <option>JPG (high quality)</option>
                  <option>PNG (transparent background)</option>
                  <option>PSD (layered Photoshop file)</option>
                  <option>TIFF (print-ready)</option>
                  <option>Same as original</option>
                  <option>Multiple formats (specify below)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-text-muted mb-1.5">
                  Max file size limit
                </label>
                <select
                  id="specFileSize"
                  value={specs.maxFileSize}
                  onChange={(e) => setSpecs({ ...specs, maxFileSize: e.target.value })}
                  className="digi-input"
                >
                  <option>No limit</option>
                  <option>Under 500 KB</option>
                  <option>Under 1 MB</option>
                  <option>Under 2 MB</option>
                  <option>Under 5 MB</option>
                  <option>Under 10 MB</option>
                  <option>Custom - specify in notes</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-text-muted mb-1.5">
                  Color space
                </label>
                <select
                  id="specColorSpace"
                  value={specs.colorSpace}
                  onChange={(e) => setSpecs({ ...specs, colorSpace: e.target.value })}
                  className="digi-input"
                >
                  <option>sRGB (standard web)</option>
                  <option>Adobe RGB</option>
                  <option>CMYK (print)</option>
                  <option>Keep original</option>
                </select>
              </div>
            </div>

            {/* Background color */}
            <div className="digi-card p-6 space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-bg-surface border border-slate-400/15 flex items-center justify-center text-accent">
                  <Palette className="w-4 h-4" />
                </span>
                <h3 className="font-display font-bold text-base text-text-primary">
                  Background color
                </h3>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-text-muted mb-1.5">
                  Background type
                </label>
                <select
                  id="specBgType"
                  value={specs.backgroundType}
                  onChange={(e) => setSpecs({ ...specs, backgroundType: e.target.value })}
                  className="digi-input"
                >
                  <option>White (#FFFFFF)</option>
                  <option>Transparent (PNG only)</option>
                  <option>Custom color</option>
                  <option>Keep original background</option>
                  <option>Gradient - specify in notes</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-text-muted mb-1.5">
                  Custom color hex
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="specBgColor"
                    type="color"
                    value={/^#[0-9A-Fa-f]{6}$/.test(specs.backgroundHex) ? specs.backgroundHex : '#ffffff'}
                    onChange={(e) =>
                      setSpecs({ ...specs, backgroundHex: e.target.value.toUpperCase() })
                    }
                    className="w-12 h-11 rounded-lg bg-bg-surface border border-slate-400/20 cursor-pointer p-1"
                  />
                  <input
                    id="specBgHex"
                    type="text"
                    value={specs.backgroundHex}
                    onChange={(e) => setSpecs({ ...specs, backgroundHex: e.target.value })}
                    className="digi-input font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Reference files & notes */}
            <div className="digi-card p-6 space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-bg-surface border border-slate-400/15 flex items-center justify-center text-accent">
                  <UploadCloud className="w-4 h-4" />
                </span>
                <h3 className="font-display font-bold text-base text-text-primary">
                  Style guide &amp; reference files
                </h3>
              </div>

              <label className="block border-2 border-dashed border-slate-600/70 hover:border-accent rounded-xl p-5 text-center cursor-pointer transition-colors bg-bg-surface/40">
                <input
                  id="refFileInput"
                  type="file"
                  multiple
                  accept="image/*,.psd,.pdf,.atn,.zip,.tif,.tiff"
                  onChange={(e) => handleRefFileUpload(e.target.files)}
                  className="hidden"
                />
                {uploadingRef ? (
                  <span className="inline-flex items-center gap-2 text-sm text-accent">
                    <Loader2 className="w-4 h-4 animate-spin" /> Uploading reference file...
                  </span>
                ) : (
                  <>
                    <p className="text-sm font-medium text-text-primary">
                      Drop style guides or sample references here
                    </p>
                    <p className="text-xs font-mono text-text-muted mt-1">
                      Images, PSD, PDF, ATN, ZIP — up to 50MB each
                    </p>
                  </>
                )}
              </label>

              {refFiles.length > 0 ? (
                <div className="space-y-1.5">
                  {refFiles.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-bg-surface border border-accent/25 text-xs"
                    >
                      <span className="truncate text-text-primary">{f.originalName}</span>
                      <button
                        type="button"
                        onClick={() => setRefFiles((prev) => prev.filter((r) => r.id !== f.id))}
                        className="text-text-muted hover:text-coral"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-text-muted mb-1.5">
                  Additional specification notes
                </label>
                <textarea
                  id="specNotes"
                  rows={3}
                  placeholder="Margin padding (e.g., 10%), shadow opacity, file naming pattern..."
                  value={specs.additionalNotes}
                  onChange={(e) => setSpecs({ ...specs, additionalNotes: e.target.value })}
                  className="digi-input resize-none"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 flex flex-col-reverse sm:flex-row items-center justify-between gap-4 border-t border-slate-400/10">
            <button type="button" onClick={() => goToStep(2)} className="btn-outline w-full sm:w-auto">
              <ArrowLeft className="w-4 h-4" /> Back to quantities
            </button>
            <button
              type="button"
              data-testid="step3-continue"
              onClick={() => goToStep(4)}
              className="btn-primary w-full sm:w-auto"
            >
              Continue to image links <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* STEP 4: ADD IMAGE LINKS */}
      {step === 4 ? (
        <div className="max-w-3xl mx-auto space-y-6">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
              Add your image links
            </h2>
            <p className="text-sm text-text-secondary mt-1">
              Paste Google Drive, Dropbox, WeTransfer, FTP, or direct image folder links (one per
              line). You can also send links later via email.
            </p>
          </div>

          <div className="digi-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <label
                htmlFor="linksArea"
                className="text-xs font-mono uppercase tracking-wider text-text-secondary flex items-center gap-2"
              >
                <Link2 className="w-4 h-4 text-accent" /> Cloud Folder or File URLs
              </label>
              <span className="text-xs font-mono text-accent">
                Links detected: <strong>{detectedLinks.length}</strong>
              </span>
            </div>

            <textarea
              id="linksArea"
              rows={7}
              placeholder={`https://drive.google.com/drive/folders/...\nhttps://www.dropbox.com/sh/...\nhttps://we.tl/...`}
              value={linksText}
              onChange={(e) => setLinksText(e.target.value)}
              className="digi-input font-mono text-sm"
            />

            {detectedLinks.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {detectedLinks.map((url, idx) => (
                  <span
                    key={`${url}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/10 border border-accent/30 text-xs text-accent"
                  >
                    <Check className="w-3 h-3" /> {detectLinkSource(url)}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="pt-4 flex flex-col-reverse sm:flex-row items-center justify-between gap-4 border-t border-slate-400/10">
            <button type="button" onClick={() => goToStep(3)} className="btn-outline w-full sm:w-auto">
              <ArrowLeft className="w-4 h-4" /> Back to specifications
            </button>
            <button
              type="button"
              data-testid="step4-continue"
              onClick={() => goToStep(5)}
              className="btn-primary w-full sm:w-auto"
            >
              Review &amp; send <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* STEP 5: REVIEW & SEND */}
      {step === 5 ? (
        <form onSubmit={handleSubmitOrder} className="space-y-6">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
              Review &amp; send order
            </h2>
            <p className="text-sm text-text-secondary mt-1">
              Verify your services, output specs, and contact details below. No upfront payment
              charged today.
            </p>
          </div>

          {/* SLA Banner */}
          <div className="rounded-2xl bg-accent/10 border border-accent/30 p-4 flex items-start gap-3">
            <Clock className="w-5 h-5 text-accent shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-text-primary leading-relaxed">
              {slaNotice ||
                'Orders sent between 7:00 AM – 10:00 PM IST receive a response within 2 hours. Orders outside these hours are responded to within 6–8 hours.'}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6 items-start">
            {/* Customer details */}
            <div className="digi-card p-6 space-y-4">
              <h3 className="font-display font-bold text-lg text-text-primary">Your details</h3>

              {formError ? (
                <div className="p-3.5 rounded-xl bg-coral/10 border border-coral/40 text-coral text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {formError}
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                    Your name *
                  </label>
                  <input
                    id="orderCustomerName"
                    required
                    type="text"
                    placeholder="John Smith"
                    value={customer.name}
                    onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                    className="digi-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                    Email address *
                  </label>
                  <input
                    id="orderCustomerEmail"
                    required
                    type="email"
                    placeholder="john@company.com"
                    value={customer.email}
                    onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                    className="digi-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                    Company name
                  </label>
                  <input
                    id="orderCustomerCompany"
                    type="text"
                    placeholder="Acme Studio"
                    value={customer.company}
                    onChange={(e) => setCustomer({ ...customer, company: e.target.value })}
                    className="digi-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                    Phone / WhatsApp
                  </label>
                  <input
                    id="orderCustomerPhone"
                    type="text"
                    placeholder="+1 555 019 2834"
                    value={customer.phone}
                    onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                    className="digi-input"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                  Special instructions
                </label>
                <textarea
                  id="orderSpecialInstructions"
                  rows={4}
                  placeholder="Deadlines, brand guidelines, or specific notes for your project manager..."
                  value={customer.specialInstructions}
                  onChange={(e) =>
                    setCustomer({ ...customer, specialInstructions: e.target.value })
                  }
                  className="digi-input resize-none"
                />
              </div>
            </div>

            {/* Complete Order & Spec Recap */}
            <div className="space-y-4">
              <div className="digi-card p-6">
                <h3 className="font-display font-bold text-lg text-text-primary mb-4">
                  Order summary
                </h3>
                <div className="space-y-2.5 text-sm pb-4 border-b border-slate-400/10">
                  {orderTotals.items.map((item) => (
                    <div key={item.pricingId} className="flex items-center justify-between gap-3">
                      <span className="text-text-secondary">
                        {item.serviceName} × {item.quantity}
                      </span>
                      <span className="font-mono text-text-primary">
                        {formatUSD(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-2 text-xs text-text-muted">
                    <span>Total images</span>
                    <span className="font-mono text-text-primary font-semibold">
                      {orderTotals.totalImages}
                    </span>
                  </div>
                </div>
                <div className="flex items-baseline justify-between pt-4">
                  <span className="font-display font-semibold text-sm">Estimated total</span>
                  <span className="font-mono font-bold text-2xl text-accent">
                    {formatUSD(orderTotals.estimatedTotal)}
                  </span>
                </div>
              </div>

              <div className="digi-card p-6 text-xs space-y-2 text-text-secondary">
                <h4 className="font-display font-bold text-sm text-text-primary mb-2">
                  Specifications recap
                </h4>
                <p>
                  <strong className="text-text-primary">Dimensions:</strong>{' '}
                  {specs.widthPx && specs.heightPx
                    ? `${specs.widthPx} × ${specs.heightPx}px`
                    : specs.presetSize}
                </p>
                <p>
                  <strong className="text-text-primary">DPI &amp; Format:</strong> {specs.dpi} ·{' '}
                  {specs.outputFormat}
                </p>
                <p>
                  <strong className="text-text-primary">Color &amp; Background:</strong>{' '}
                  {specs.colorSpace} · {specs.backgroundType} ({specs.backgroundHex})
                </p>
                <p>
                  <strong className="text-text-primary">Included free:</strong>{' '}
                  {specs.freeExtras.join(', ') || 'None selected'}
                </p>
                <p>
                  <strong className="text-text-primary">Image links:</strong>{' '}
                  {detectedLinks.length} link(s) attached
                </p>
                <p>
                  <strong className="text-text-primary">Reference files:</strong> {refFiles.length}{' '}
                  file(s) uploaded
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 flex flex-col-reverse sm:flex-row items-center justify-between gap-4 border-t border-slate-400/10">
            <button type="button" onClick={() => goToStep(4)} className="btn-outline w-full sm:w-auto">
              <ArrowLeft className="w-4 h-4" /> Back to image links
            </button>
            <button
              type="submit"
              data-testid="submit-order-btn"
              disabled={submitting}
              className="btn-primary w-full sm:w-auto min-w-[210px]"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Sending order...
                </>
              ) : (
                <>
                  Send order <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
