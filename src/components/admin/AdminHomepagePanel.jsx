'use client';

import { useEffect, useState } from 'react';
import {
  Save,
  RotateCcw,
  Upload,
  Plus,
  Trash2,
  ExternalLink,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

const SECTIONS = [
  { id: 'hero', label: 'Top Banner & Hero' },
  { id: 'steps', label: 'How It Works' },
  { id: 'showcase', label: 'Interactive Showcase' },
  { id: 'vehicles', label: 'Cars & Bikes Gallery' },
  { id: 'why-pricing', label: 'Why Us & Pricing' },
];

function ImageField({ label, value, onChange }) {
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch('/api/admin/homepage/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      onChange(data.url);
      toast({ title: 'Image uploaded', description: 'Remember to click Save & Publish.' });
    } catch (err) {
      toast({ title: 'Upload failed', description: err.message, variant: 'error' });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <label className="text-[11px] font-mono uppercase text-text-muted block">{label}</label>
      <div className="flex items-center gap-2">
        <div className="w-16 h-11 rounded-lg border border-gray-200 bg-gray-50 overflow-hidden shrink-0">
          {value ? (
            <img src={value} alt={label} className="w-full h-full object-cover" />
          ) : null}
        </div>
        <input
          type="text"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="/images/showcase/..."
          className="digi-input text-xs flex-1"
        />
        <label className="btn-outline !py-2 !px-3 text-xs cursor-pointer shrink-0">
          {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
          {uploading ? 'Uploading...' : 'Upload'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleUpload}
            className="hidden"
          />
        </label>
      </div>
    </div>
  );
}

export default function AdminHomepagePanel() {
  const { toast } = useToast();
  const [content, setContent] = useState(null);
  const [activeSection, setActiveSection] = useState('hero');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [savedAt, setSavedAt] = useState('');

  const loadContent = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/homepage', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load homepage content.');
      setContent(data.content);
      if (data.updatedAt) setSavedAt(new Date(data.updatedAt).toLocaleString());
    } catch (err) {
      toast({ title: 'Load failed', description: err.message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async () => {
    if (!content) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/homepage', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed.');
      setContent(data.content);
      setSavedAt(new Date().toLocaleTimeString());
      toast({
        title: 'Homepage published!',
        description: 'Changes are now live on the Homepage and Dashboard.',
      });
    } catch (err) {
      toast({ title: 'Save failed', description: err.message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    if (!confirm('Reset all homepage text and showcase images back to built-in defaults?')) return;
    setResetting(true);
    try {
      const res = await fetch('/api/admin/homepage', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reset failed.');
      setContent(data.content);
      toast({ title: 'Homepage reset to defaults' });
    } catch (err) {
      toast({ title: 'Reset failed', description: err.message, variant: 'error' });
    } finally {
      setResetting(false);
    }
  };

  const updateField = (key, value) => {
    setContent((prev) => ({ ...prev, [key]: value }));
  };

  const updateArrayItem = (arrayKey, idx, field, value) => {
    setContent((prev) => {
      const next = [...(prev[arrayKey] || [])];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, [arrayKey]: next };
    });
  };

  const addTransformItem = (arrayKey) => {
    setContent((prev) => ({
      ...prev,
      [arrayKey]: [
        ...(prev[arrayKey] || []),
        {
          model: 'New Vehicle',
          title: 'Service Bay → Showroom',
          before: '/images/showcase/dealer-bmw-before.webp',
          after: '/images/showcase/dealer-bmw-after.webp',
          beforeLabel: 'ORIGINAL',
          afterLabel: 'SHOWROOM',
        },
      ],
    }));
  };

  const removeTransformItem = (arrayKey, idx) => {
    setContent((prev) => {
      const list = prev[arrayKey] || [];
      if (list.length <= 1) return prev;
      return { ...prev, [arrayKey]: list.filter((_, i) => i !== idx) };
    });
  };

  if (loading || !content) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-sm text-text-secondary">
        <Loader2 className="w-5 h-5 animate-spin text-accent" /> Loading Homepage Editor...
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="admin-homepage-panel">
      {/* Header + Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-2xl text-text-primary">
            Homepage Content Editor
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Edit headlines, TEAM SQUAREWORK story, Before/After showcase photos, features, and pricing live.
            {savedAt ? (
              <span className="ml-2 inline-flex items-center gap-1 text-accent font-mono">
                <CheckCircle2 className="w-3 h-3" /> Last saved: {savedAt}
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="btn-outline !py-2 !px-3 text-xs"
          >
            <ExternalLink className="w-3.5 h-3.5" /> View Live Home
          </a>
          <button
            type="button"
            disabled={resetting}
            onClick={handleResetDefaults}
            className="btn-outline !py-2 !px-3 text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            data-testid="admin-homepage-save-btn"
            className="btn-primary !py-2 !px-4 text-xs"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'Publishing...' : 'Save & Publish'}
          </button>
        </div>
      </div>

      {/* Section Switcher Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-gray-200 pb-3">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setActiveSection(s.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
              activeSection === s.id
                ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* SECTION 1: TOP STORY BANNER & HERO */}
      {activeSection === 'hero' ? (
        <div className="space-y-6">
          <div className="digi-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base text-text-primary">
                  Top Brand Story Banner (Homepage &amp; Dashboard)
                </h3>
                <p className="text-xs text-text-secondary">
                  Displays above the Hero on `/` and at the top of `/dashboard`.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(content.showStoryBanner)}
                  onChange={(e) => updateField('showStoryBanner', e.target.checked)}
                  className="accent-[#0284C7] w-4 h-4"
                />
                Show Banner
              </label>
            </div>

            <div>
              <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                Banner Eyebrow Label
              </label>
              <input
                type="text"
                value={content.storyLabel}
                onChange={(e) => updateField('storyLabel', e.target.value)}
                className="digi-input text-sm"
              />
            </div>

            <div>
              <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                Brand Story Paragraph
              </label>
              <textarea
                rows={4}
                value={content.storyText}
                onChange={(e) => updateField('storyText', e.target.value)}
                data-testid="admin-story-text-input"
                className="digi-input text-sm"
              />
            </div>

            <div>
              <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                Highlight Quote / Tagline
              </label>
              <input
                type="text"
                value={content.storyQuote}
                onChange={(e) => updateField('storyQuote', e.target.value)}
                data-testid="admin-story-quote-input"
                className="digi-input text-sm"
              />
            </div>
          </div>

          <div className="digi-card p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-text-primary">
              Hero Section &amp; Main Before/After Slider
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                  Hero Eyebrow
                </label>
                <input
                  type="text"
                  value={content.heroEyebrow}
                  onChange={(e) => updateField('heroEyebrow', e.target.value)}
                  className="digi-input text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                  Hero Main Headline (H1)
                </label>
                <input
                  type="text"
                  value={content.heroTitle}
                  onChange={(e) => updateField('heroTitle', e.target.value)}
                  data-testid="admin-hero-title-input"
                  className="digi-input text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                Hero Subtitle
              </label>
              <textarea
                rows={2}
                value={content.heroSubtitle}
                onChange={(e) => updateField('heroSubtitle', e.target.value)}
                className="digi-input text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                  Primary Button Text
                </label>
                <input
                  type="text"
                  value={content.heroPrimaryCta}
                  onChange={(e) => updateField('heroPrimaryCta', e.target.value)}
                  className="digi-input text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                  Secondary Button Text
                </label>
                <input
                  type="text"
                  value={content.heroSecondaryCta}
                  onChange={(e) => updateField('heroSecondaryCta', e.target.value)}
                  className="digi-input text-sm"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-gray-200 grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ImageField
                label="Hero Before Image"
                value={content.heroBeforeImage}
                onChange={(v) => updateField('heroBeforeImage', v)}
              />
              <ImageField
                label="Hero After Image"
                value={content.heroAfterImage}
                onChange={(v) => updateField('heroAfterImage', v)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                  Before Badge
                </label>
                <input
                  type="text"
                  value={content.heroBeforeLabel}
                  onChange={(e) => updateField('heroBeforeLabel', e.target.value)}
                  className="digi-input text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                  After Badge
                </label>
                <input
                  type="text"
                  value={content.heroAfterLabel}
                  onChange={(e) => updateField('heroAfterLabel', e.target.value)}
                  className="digi-input text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                  Slider Caption
                </label>
                <input
                  type="text"
                  value={content.heroCaption}
                  onChange={(e) => updateField('heroCaption', e.target.value)}
                  className="digi-input text-sm"
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* SECTION 2: HOW IT WORKS */}
      {activeSection === 'steps' ? (
        <div className="digi-card p-6 space-y-5">
          <h3 className="font-display font-bold text-base text-text-primary">
            How It Works (3 Steps)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                Section Label
              </label>
              <input
                type="text"
                value={content.howItWorksLabel}
                onChange={(e) => updateField('howItWorksLabel', e.target.value)}
                className="digi-input text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                Section Headline
              </label>
              <input
                type="text"
                value={content.howItWorksTitle}
                onChange={(e) => updateField('howItWorksTitle', e.target.value)}
                className="digi-input text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            {(content.steps || []).map((step, idx) => (
              <div key={idx} className="p-4 rounded-xl border border-gray-200 bg-bg-subtle space-y-3">
                <p className="text-xs font-mono font-bold text-accent">STEP 0{idx + 1}</p>
                <input
                  type="text"
                  value={step.title}
                  onChange={(e) => updateArrayItem('steps', idx, 'title', e.target.value)}
                  placeholder="Step title"
                  className="digi-input text-sm"
                />
                <textarea
                  rows={3}
                  value={step.description}
                  onChange={(e) => updateArrayItem('steps', idx, 'description', e.target.value)}
                  placeholder="Step description"
                  className="digi-input text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* SECTION 3: INTERACTIVE SHOWCASE */}
      {activeSection === 'showcase' ? (
        <div className="space-y-4">
          <div className="digi-card p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-text-primary">
              Before &amp; After Interactive Showcase
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="text"
                value={content.showcaseLabel}
                onChange={(e) => updateField('showcaseLabel', e.target.value)}
                placeholder="Section label"
                className="digi-input text-sm"
              />
              <input
                type="text"
                value={content.showcaseTitle}
                onChange={(e) => updateField('showcaseTitle', e.target.value)}
                placeholder="Section title"
                className="digi-input text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={content.showcaseSubtitle}
              onChange={(e) => updateField('showcaseSubtitle', e.target.value)}
              placeholder="Section subtitle"
              className="digi-input text-sm"
            />
          </div>

          {(content.showcaseExamples || []).map((ex, idx) => (
            <div key={ex.id || idx} className="digi-card p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                    Tab Button Label #{idx + 1}
                  </label>
                  <input
                    type="text"
                    value={ex.tab}
                    onChange={(e) => updateArrayItem('showcaseExamples', idx, 'tab', e.target.value)}
                    className="digi-input text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-mono uppercase text-text-muted block mb-1">
                    Card Headline
                  </label>
                  <input
                    type="text"
                    value={ex.title}
                    onChange={(e) => updateArrayItem('showcaseExamples', idx, 'title', e.target.value)}
                    className="digi-input text-sm"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                value={ex.subtitle}
                onChange={(e) => updateArrayItem('showcaseExamples', idx, 'subtitle', e.target.value)}
                className="digi-input text-xs"
              />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ImageField
                  label="Before Image"
                  value={ex.before}
                  onChange={(v) => updateArrayItem('showcaseExamples', idx, 'before', v)}
                />
                <ImageField
                  label="After Image"
                  value={ex.after}
                  onChange={(v) => updateArrayItem('showcaseExamples', idx, 'after', v)}
                />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* SECTION 4: CAR & BIKE GALLERIES */}
      {activeSection === 'vehicles' ? (
        <div className="space-y-6">
          {[
            {
              heading: 'Car Photo Transformations',
              labelKey: 'carsLabel',
              titleKey: 'carsTitle',
              subKey: 'carsSubtitle',
              itemsKey: 'carItems',
            },
            {
              heading: 'Motorcycle Photo Transformations',
              labelKey: 'bikesLabel',
              titleKey: 'bikesTitle',
              subKey: 'bikesSubtitle',
              itemsKey: 'bikeItems',
            },
          ].map((group) => (
            <div key={group.itemsKey} className="digi-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display font-bold text-base text-text-primary">
                  {group.heading} ({(content[group.itemsKey] || []).length})
                </h3>
                <button
                  type="button"
                  onClick={() => addTransformItem(group.itemsKey)}
                  className="btn-outline !py-1.5 !px-3 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Vehicle Card
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={content[group.titleKey]}
                  onChange={(e) => updateField(group.titleKey, e.target.value)}
                  className="digi-input text-sm"
                />
                <input
                  type="text"
                  value={content[group.subKey]}
                  onChange={(e) => updateField(group.subKey, e.target.value)}
                  className="digi-input text-sm"
                />
              </div>

              <div className="space-y-4 pt-2">
                {(content[group.itemsKey] || []).map((item, idx) => (
                  <div key={idx} className="p-4 rounded-xl border border-gray-200 bg-bg-subtle space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-accent">Card #{idx + 1}</span>
                      {(content[group.itemsKey] || []).length > 1 ? (
                        <button
                          type="button"
                          onClick={() => removeTransformItem(group.itemsKey, idx)}
                          className="text-xs text-coral hover:underline inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={item.model}
                        onChange={(e) => updateArrayItem(group.itemsKey, idx, 'model', e.target.value)}
                        placeholder="Vehicle Model"
                        className="digi-input text-sm"
                      />
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => updateArrayItem(group.itemsKey, idx, 'title', e.target.value)}
                        placeholder="Transformation Subtitle"
                        className="digi-input text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <ImageField
                        label="Before Image"
                        value={item.before}
                        onChange={(v) => updateArrayItem(group.itemsKey, idx, 'before', v)}
                      />
                      <ImageField
                        label="After Image"
                        value={item.after}
                        onChange={(v) => updateArrayItem(group.itemsKey, idx, 'after', v)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* SECTION 5: WHY US & PRICING */}
      {activeSection === 'why-pricing' ? (
        <div className="space-y-6">
          <div className="digi-card p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-text-primary">
              Why Choose TSW Auto AI (4 Feature Cards)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="text"
                value={content.whyLabel}
                onChange={(e) => updateField('whyLabel', e.target.value)}
                className="digi-input text-sm"
              />
              <input
                type="text"
                value={content.whyTitle}
                onChange={(e) => updateField('whyTitle', e.target.value)}
                className="digi-input text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(content.whyItems || []).map((item, idx) => (
                <div key={idx} className="p-4 rounded-xl border border-gray-200 bg-bg-subtle space-y-2.5">
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => updateArrayItem('whyItems', idx, 'title', e.target.value)}
                    className="digi-input text-sm"
                  />
                  <textarea
                    rows={2}
                    value={item.description}
                    onChange={(e) => updateArrayItem('whyItems', idx, 'description', e.target.value)}
                    className="digi-input text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="digi-card p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-text-primary">
              Homepage Pricing Section
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="text"
                value={content.pricingLabel}
                onChange={(e) => updateField('pricingLabel', e.target.value)}
                className="digi-input text-sm"
              />
              <input
                type="text"
                value={content.pricingTitle}
                onChange={(e) => updateField('pricingTitle', e.target.value)}
                className="digi-input text-sm"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
              <div className="p-4 rounded-xl border border-gray-200 bg-bg-subtle space-y-3">
                <p className="text-xs font-mono font-bold text-text-muted">FREE TRIAL CARD</p>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={content.freePlanTitle}
                    onChange={(e) => updateField('freePlanTitle', e.target.value)}
                    className="digi-input text-xs"
                  />
                  <input
                    type="text"
                    value={content.freePlanPrice}
                    onChange={(e) => updateField('freePlanPrice', e.target.value)}
                    className="digi-input text-xs"
                  />
                  <input
                    type="text"
                    value={content.freePlanUnit}
                    onChange={(e) => updateField('freePlanUnit', e.target.value)}
                    className="digi-input text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  value={content.freePlanDesc}
                  onChange={(e) => updateField('freePlanDesc', e.target.value)}
                  className="digi-input text-xs"
                />
                <div>
                  <label className="text-[10px] font-mono text-text-muted block mb-1">
                    Bullet points (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={(content.freePlanBullets || []).join('\n')}
                    onChange={(e) =>
                      updateField(
                        'freePlanBullets',
                        e.target.value.split('\n').map((s) => s.trim())
                      )
                    }
                    className="digi-input text-xs"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl border border-gray-200 bg-bg-subtle space-y-3">
                <p className="text-xs font-mono font-bold text-accent">PAY-AS-YOU-GO CARD</p>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={content.paidPlanTitle}
                    onChange={(e) => updateField('paidPlanTitle', e.target.value)}
                    className="digi-input text-xs"
                  />
                  <input
                    type="text"
                    value={content.paidPlanPrice}
                    onChange={(e) => updateField('paidPlanPrice', e.target.value)}
                    className="digi-input text-xs"
                  />
                  <input
                    type="text"
                    value={content.paidPlanUnit}
                    onChange={(e) => updateField('paidPlanUnit', e.target.value)}
                    className="digi-input text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  value={content.paidPlanDesc}
                  onChange={(e) => updateField('paidPlanDesc', e.target.value)}
                  className="digi-input text-xs"
                />
                <div>
                  <label className="text-[10px] font-mono text-text-muted block mb-1">
                    Bullet points (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={(content.paidPlanBullets || []).join('\n')}
                    onChange={(e) =>
                      updateField(
                        'paidPlanBullets',
                        e.target.value.split('\n').map((s) => s.trim())
                      )
                    }
                    className="digi-input text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
