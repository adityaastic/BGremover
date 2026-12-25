'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

export function TestimonialsPanel() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ authorName: '', country: '', role: '', quote: '', rating: 5 });

  const load = async () => {
    const res = await fetch('/api/admin/content?resource=testimonials');
    if (res.ok) setItems((await res.json()).items || []);
  };
  useEffect(() => {
    load();
  }, []);

  const add = async (e) => {
    e.preventDefault();
    const res = await fetch('/api/admin/content?resource=testimonials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, featured: true, isActive: true }),
    });
    if (res.ok) {
      toast({ title: 'Testimonial added' });
      setForm({ authorName: '', country: '', role: '', quote: '', rating: 5 });
      load();
    }
  };

  const remove = async (id) => {
    await fetch(`/api/admin/content/${id}?resource=testimonials`, { method: 'DELETE' });
    toast({ title: 'Testimonial removed' });
    load();
  };

  return (
    <div className="space-y-5">
      <h2 className="font-display font-bold text-2xl text-text-primary">
        Testimonials ({items.length})
      </h2>
      <form onSubmit={add} className="digi-card p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            required
            placeholder="Author name"
            value={form.authorName}
            onChange={(e) => setForm({ ...form, authorName: e.target.value })}
            className="digi-input text-sm"
          />
          <input
            placeholder="Role / Title"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            className="digi-input text-sm"
          />
          <input
            placeholder="Country"
            value={form.country}
            onChange={(e) => setForm({ ...form, country: e.target.value })}
            className="digi-input text-sm"
          />
        </div>
        <textarea
          required
          rows={2}
          placeholder="Client review quote..."
          value={form.quote}
          onChange={(e) => setForm({ ...form, quote: e.target.value })}
          className="digi-input text-sm"
        />
        <button type="submit" className="btn-primary py-2.5 text-xs">
          <Plus className="w-4 h-4" /> Add Testimonial
        </button>
      </form>
      <div className="space-y-2.5">
        {items.map((t) => (
          <div key={t._id} className="digi-card p-4 flex items-start justify-between gap-4">
            <div>
              <p className="font-semibold text-sm text-text-primary">
                {t.authorName} <span className="text-xs text-text-muted">({t.country})</span>
              </p>
              <p className="text-xs text-text-secondary mt-1">&ldquo;{t.quote}&rdquo;</p>
            </div>
            <button type="button" onClick={() => remove(t._id)} className="text-text-muted hover:text-coral">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FaqsPanel() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ category: 'General', question: '', answer: '' });

  const load = async () => {
    const res = await fetch('/api/admin/content?resource=faqs');
    if (res.ok) setItems((await res.json()).items || []);
  };
  useEffect(() => {
    load();
  }, []);

  const add = async (e) => {
    e.preventDefault();
    const res = await fetch('/api/admin/content?resource=faqs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, isActive: true }),
    });
    if (res.ok) {
      toast({ title: 'FAQ added' });
      setForm({ category: 'General', question: '', answer: '' });
      load();
    }
  };

  const remove = async (id) => {
    await fetch(`/api/admin/content/${id}?resource=faqs`, { method: 'DELETE' });
    toast({ title: 'FAQ deleted' });
    load();
  };

  return (
    <div className="space-y-5">
      <h2 className="font-display font-bold text-2xl text-text-primary">FAQs ({items.length})</h2>
      <form onSubmit={add} className="digi-card p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3">
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="digi-input text-sm"
          >
            {['General', 'Pricing', 'Process', 'Quality', 'Technical', 'Services', 'FreeTrial'].map(
              (c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              )
            )}
          </select>
          <input
            required
            placeholder="FAQ Question"
            value={form.question}
            onChange={(e) => setForm({ ...form, question: e.target.value })}
            className="digi-input text-sm"
          />
        </div>
        <textarea
          required
          rows={2}
          placeholder="Answer..."
          value={form.answer}
          onChange={(e) => setForm({ ...form, answer: e.target.value })}
          className="digi-input text-sm"
        />
        <button type="submit" className="btn-primary py-2.5 text-xs">
          <Plus className="w-4 h-4" /> Add FAQ
        </button>
      </form>
      <div className="space-y-2">
        {items.map((f) => (
          <div key={f._id} className="digi-card p-4 flex items-start justify-between gap-4">
            <div>
              <span className="text-[10px] font-mono uppercase text-accent">{f.category}</span>
              <p className="font-semibold text-sm text-text-primary">{f.question}</p>
              <p className="text-xs text-text-secondary mt-1">{f.answer}</p>
            </div>
            <button type="button" onClick={() => remove(f._id)} className="text-text-muted hover:text-coral">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CaseStudiesPanel() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({
    clientName: '',
    industry: '',
    country: '',
    headline: '',
    summary: '',
    challenge: '',
    solution: '',
  });

  const load = async () => {
    const res = await fetch('/api/admin/content?resource=case-studies');
    if (res.ok) setItems((await res.json()).items || []);
  };
  useEffect(() => {
    load();
  }, []);

  const add = async (e) => {
    e.preventDefault();
    const res = await fetch('/api/admin/content?resource=case-studies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        results: ['24-hour consistent turnaround', '99% first-pass approval'],
        metrics: [{ label: 'Turnaround', value: '24 hrs' }],
      }),
    });
    if (res.ok) {
      toast({ title: 'Case study created' });
      setForm({ clientName: '', industry: '', country: '', headline: '', summary: '', challenge: '', solution: '' });
      load();
    }
  };

  const remove = async (id) => {
    await fetch(`/api/admin/content/${id}?resource=case-studies`, { method: 'DELETE' });
    toast({ title: 'Case study deleted' });
    load();
  };

  return (
    <div className="space-y-5">
      <h2 className="font-display font-bold text-2xl text-text-primary">
        Case Studies ({items.length})
      </h2>
      <form onSubmit={add} className="digi-card p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input required placeholder="Client name" value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} className="digi-input text-sm" />
          <input required placeholder="Industry" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} className="digi-input text-sm" />
          <input placeholder="Country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className="digi-input text-sm" />
        </div>
        <input required placeholder="Headline" value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} className="digi-input text-sm" />
        <textarea required rows={2} placeholder="Summary" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} className="digi-input text-sm" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <textarea required rows={2} placeholder="Challenge" value={form.challenge} onChange={(e) => setForm({ ...form, challenge: e.target.value })} className="digi-input text-sm" />
          <textarea required rows={2} placeholder="Solution" value={form.solution} onChange={(e) => setForm({ ...form, solution: e.target.value })} className="digi-input text-sm" />
        </div>
        <button type="submit" className="btn-primary py-2.5 text-xs">
          <Plus className="w-4 h-4" /> Add Case Study
        </button>
      </form>
      <div className="space-y-2">
        {items.map((cs) => (
          <div key={cs._id} className="digi-card p-4 flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-sm text-text-primary">
                {cs.clientName} · <span className="text-accent font-mono text-xs">{cs.industry}</span>
              </p>
              <p className="text-xs text-text-secondary mt-0.5">{cs.headline}</p>
            </div>
            <button type="button" onClick={() => remove(cs._id)} className="text-text-muted hover:text-coral">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BlogPostsPanel() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({
    title: '',
    category: 'E-Commerce',
    excerpt: '',
    content: '',
    status: 'published',
  });

  const load = async () => {
    const res = await fetch('/api/admin/content?resource=blog-posts');
    if (res.ok) setItems((await res.json()).items || []);
  };
  useEffect(() => {
    load();
  }, []);

  const add = async (e) => {
    e.preventDefault();
    const res = await fetch('/api/admin/content?resource=blog-posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      toast({ title: 'Blog post published' });
      setForm({ title: '', category: 'E-Commerce', excerpt: '', content: '', status: 'published' });
      load();
    }
  };

  const remove = async (id) => {
    await fetch(`/api/admin/content/${id}?resource=blog-posts`, { method: 'DELETE' });
    toast({ title: 'Post deleted' });
    load();
  };

  return (
    <div className="space-y-5">
      <h2 className="font-display font-bold text-2xl text-text-primary">
        Blog Articles ({items.length})
      </h2>
      <form onSubmit={add} className="digi-card p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px] gap-3">
          <input required placeholder="Article title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="digi-input text-sm" />
          <input required placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="digi-input text-sm" />
        </div>
        <input required placeholder="Short excerpt" value={form.excerpt} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} className="digi-input text-sm" />
        <textarea required rows={4} placeholder="Full article content..." value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className="digi-input text-sm" />
        <button type="submit" className="btn-primary py-2.5 text-xs">
          <Plus className="w-4 h-4" /> Publish Article
        </button>
      </form>
      <div className="space-y-2">
        {items.map((p) => (
          <div key={p._id} className="digi-card p-4 flex items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-mono uppercase text-accent">{p.category}</span>
              <p className="font-semibold text-sm text-text-primary">{p.title}</p>
              <p className="text-xs text-text-muted">/blog/{p.slug}</p>
            </div>
            <button type="button" onClick={() => remove(p._id)} className="text-text-muted hover:text-coral">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
