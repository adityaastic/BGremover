'use client';

import { useState } from 'react';
import { Send, Calendar, CheckCircle2, Loader2 } from 'lucide-react';
import { useToast } from './ToastProvider';

export default function ContactFormClient() {
  const { toast } = useToast();
  const [mode, setMode] = useState('contact');
  const [form, setForm] = useState({
    name: '',
    email: '',
    company: '',
    phone: '',
    service: 'E-Commerce Image Editing',
    preferredDate: '',
    preferredTime: '11:00 AM',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          type: mode === 'demo' ? 'demo_booking' : 'contact',
          sourcePage: '/contact',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed.');
      setDone(true);
      toast({
        title: mode === 'demo' ? 'Demo Request Received!' : 'Message Sent!',
        description: 'Our team responds within 2 hours during studio operating hours.',
      });
    } catch (err) {
      toast({ title: 'Error', description: err.message, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="digi-card p-8 text-center border-accent/40 space-y-4">
        <CheckCircle2 className="w-12 h-12 text-accent mx-auto" />
        <h3 className="font-display font-bold text-2xl text-text-primary">Thank you!</h3>
        <p className="text-sm text-text-secondary">
          We received your request and will reply to <strong className="text-accent">{form.email}</strong>{' '}
          shortly.
        </p>
        <button
          type="button"
          onClick={() => {
            setDone(false);
            setForm({ ...form, message: '' });
          }}
          className="btn-outline text-sm"
        >
          Send another message
        </button>
      </div>
    );
  }

  return (
    <div className="digi-card p-6 sm:p-8 space-y-6">
      <div className="flex gap-2 p-1 rounded-xl bg-bg-surface border border-slate-400/15">
        <button
          type="button"
          onClick={() => setMode('contact')}
          className={`flex-1 py-2.5 rounded-lg text-sm font-display font-semibold transition-colors ${
            mode === 'contact' ? 'bg-accent text-[#06090F]' : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          Send Enquiry
        </button>
        <button
          type="button"
          onClick={() => setMode('demo')}
          className={`flex-1 py-2.5 rounded-lg text-sm font-display font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
            mode === 'demo' ? 'bg-accent text-[#06090F]' : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          <Calendar className="w-4 h-4" /> Book 30-Min Demo
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
              Your Name *
            </label>
            <input
              required
              type="text"
              placeholder="Jane Doe"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="digi-input"
            />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
              Email Address *
            </label>
            <input
              required
              type="email"
              placeholder="jane@brand.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="digi-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
              Company / Studio
            </label>
            <input
              type="text"
              placeholder="Company Name"
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              className="digi-input"
            />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
              Phone / WhatsApp
            </label>
            <input
              type="text"
              placeholder="+1 555 234 5678"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="digi-input"
            />
          </div>
        </div>

        {mode === 'demo' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                Preferred Date
              </label>
              <input
                type="date"
                value={form.preferredDate}
                onChange={(e) => setForm({ ...form, preferredDate: e.target.value })}
                className="digi-input"
              />
            </div>
            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                Preferred Time
              </label>
              <select
                value={form.preferredTime}
                onChange={(e) => setForm({ ...form, preferredTime: e.target.value })}
                className="digi-input"
              >
                <option>09:00 AM</option>
                <option>11:00 AM</option>
                <option>02:00 PM</option>
                <option>05:00 PM</option>
              </select>
            </div>
          </div>
        ) : null}

        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
            Service of Interest
          </label>
          <select
            value={form.service}
            onChange={(e) => setForm({ ...form, service: e.target.value })}
            className="digi-input"
          >
            <option>E-Commerce Image Editing</option>
            <option>Apparel &amp; Ghost Mannequin</option>
            <option>Automotive Photo Editing</option>
            <option>Clipping Path &amp; Background Removal</option>
            <option>Fashion &amp; Portrait Retouching</option>
            <option>Real Estate Photo Editing</option>
            <option>Creative Compositing</option>
            <option>Monthly Enterprise Retainer</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
            Message *
          </label>
          <textarea
            required
            rows={4}
            placeholder="Share your image volume, turnaround needs, or custom specification questions..."
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            className="digi-input resize-none"
          />
        </div>

        <button type="submit" disabled={submitting} className="btn-primary w-full">
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          {mode === 'demo' ? 'Book 30-Min Demo' : 'Send Enquiry'}
        </button>
      </form>
    </div>
  );
}
