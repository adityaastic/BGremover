'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Clock, ArrowRight, Send, Loader2 } from 'lucide-react';
import { useToast } from './ToastProvider';

export default function BlogClient({ posts = [] }) {
  const { toast } = useToast();
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [sidebarForm, setSidebarForm] = useState({ name: '', email: '', message: '' });
  const [sending, setSending] = useState(false);

  const categories = useMemo(() => {
    const set = new Set(posts.map((p) => p.category).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [posts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      const catOk = category === 'All' || p.category === category;
      const textOk =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q));
      return catOk && textOk;
    });
  }, [posts, category, search]);

  const handleSidebarSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...sidebarForm, type: 'contact', sourcePage: '/blog' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send enquiry.');
      toast({ title: 'Message received!', description: 'Our team will follow up shortly.' });
      setSidebarForm({ name: '', email: '', message: '' });
    } catch (err) {
      toast({ title: 'Error', description: err.message, type: 'error' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1.75fr_0.85fr] gap-8 items-start">
      <div className="space-y-6">
        {/* Search & Categories */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-text-muted absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Search articles..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="digi-input pl-11"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                category === cat
                  ? 'bg-accent text-[#06090F] border-accent font-semibold'
                  : 'bg-bg-card text-text-secondary border-slate-400/15 hover:border-accent/40'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Articles Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filtered.map((post) => (
            <article
              key={post._id || post.slug}
              className="digi-card overflow-hidden flex flex-col hover:border-accent/35 transition-colors group"
            >
              <Link href={`/blog/${post.slug}`} className="block aspect-[16/10] overflow-hidden bg-bg-surface">
                <img
                  src={post.coverImage || '/images/showcase/ecommerce-after.jpg'}
                  alt={post.title}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </Link>
              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-muted mb-2">
                  <span className="text-accent uppercase">{post.category}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {post.readingTimeMinutes || 5} min read
                  </span>
                </div>
                <h2 className="font-display font-bold text-lg text-text-primary group-hover:text-accent transition-colors leading-snug">
                  <Link href={`/blog/${post.slug}`}>{post.title}</Link>
                </h2>
                <p className="text-xs sm:text-sm text-text-secondary mt-2 leading-relaxed flex-1 line-clamp-3">
                  {post.excerpt}
                </p>
                <Link
                  href={`/blog/${post.slug}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accent mt-4 hover:underline"
                >
                  Read article <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="digi-card p-8 text-center text-sm text-text-secondary">
            No articles matched your filter.
          </div>
        ) : null}
      </div>

      {/* Sidebar "Get in Touch" form (matches digi5studios.com/blog/) */}
      <aside className="space-y-6 lg:sticky lg:top-28">
        <div className="digi-card p-6">
          <span className="section-label">Need Editing Help?</span>
          <h3 className="font-display font-bold text-xl text-text-primary mt-1">Get in Touch</h3>
          <p className="text-xs text-text-secondary mt-1 mb-4">
            Ask our retouching directors about custom workflows or bulk pricing.
          </p>
          <form onSubmit={handleSidebarSubmit} className="space-y-3">
            <input
              required
              type="text"
              placeholder="Your Name"
              value={sidebarForm.name}
              onChange={(e) => setSidebarForm({ ...sidebarForm, name: e.target.value })}
              className="digi-input text-sm"
            />
            <input
              required
              type="email"
              placeholder="Work Email"
              value={sidebarForm.email}
              onChange={(e) => setSidebarForm({ ...sidebarForm, email: e.target.value })}
              className="digi-input text-sm"
            />
            <textarea
              required
              rows={4}
              placeholder="Tell us about your project..."
              value={sidebarForm.message}
              onChange={(e) => setSidebarForm({ ...sidebarForm, message: e.target.value })}
              className="digi-input text-sm resize-none"
            />
            <button type="submit" disabled={sending} className="btn-primary w-full py-3 text-sm">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {sending ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>

        <div className="digi-card p-6 border-accent/25">
          <h4 className="font-display font-bold text-base text-text-primary">
            Test our editors free
          </h4>
          <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
            Upload up to 3 product, fashion, or automotive photos and get edited files within 24
            hours.
          </p>
          <Link href="/free-trial" className="btn-outline w-full mt-4 py-2.5 text-xs">
            Start Free Trial →
          </Link>
        </div>
      </aside>
    </div>
  );
}
