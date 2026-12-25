'use client';

import { useState } from 'react';
import { X, Calendar, Clock, Send, CheckCircle2, Loader2 } from 'lucide-react';
import { useToast } from './ToastProvider';

export function BookDemoModal({ open, onClose, sourcePage = '/' }) {
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: '',
    email: '',
    company: '',
    phone: '',
    service: 'E-Commerce Image Editing',
    preferredDate: '',
    preferredTime: '11:00 AM',
    timezone: 'UTC / GMT',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, type: 'demo_booking', sourcePage }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to schedule demo.');
      setSubmitted(true);
      toast({
        title: '30-Min Demo Requested!',
        description: 'Our studio director will confirm your meeting invite shortly.',
      });
    } catch (err) {
      toast({ title: 'Could not book demo', description: err.message, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Book a 30-minute 1-on-1 demo"
    >
      <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[24px] bg-bg-card border border-slate-400/20 p-6 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={() => {
            setSubmitted(false);
            onClose();
          }}
          aria-label="Close modal"
          className="absolute top-5 right-5 w-9 h-9 rounded-lg bg-bg-surface border border-slate-400/15 flex items-center justify-center text-text-secondary hover:text-coral transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {submitted ? (
          <div className="py-8 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-accent/15 border border-accent/40 flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7 text-accent" />
            </div>
            <h3 className="font-display text-2xl font-bold text-text-primary">
              Demo Meeting Scheduled
            </h3>
            <p className="text-sm text-text-secondary max-w-sm mx-auto">
              Thank you, <strong className="text-text-primary">{form.name}</strong>. We received
              your 30-minute one-on-one session request and sent confirmation details to{' '}
              <span className="text-accent">{form.email}</span>.
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                onClose();
              }}
              className="btn-primary mt-2"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <span className="pill-badge mb-3">
              <Calendar className="w-3.5 h-3.5" /> Meeting · 30 Min One-on-One
            </span>
            <h3 className="font-display text-2xl font-bold text-text-primary">
              Book a Studio Demo
            </h3>
            <p className="text-sm text-text-secondary mt-1 mb-5">
              Discuss your monthly image volume, custom style guide, and SLA with a senior project
              manager.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                    Your Name *
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="Alex Morgan"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="digi-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                    Work Email *
                  </label>
                  <input
                    required
                    type="email"
                    placeholder="alex@brand.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="digi-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                    Company
                  </label>
                  <input
                    type="text"
                    placeholder="Brand or Agency"
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                    className="digi-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                    Primary Service
                  </label>
                  <select
                    value={form.service}
                    onChange={(e) => setForm({ ...form, service: e.target.value })}
                    className="digi-input h-[46px] py-2 truncate"
                  >
                    <option>E-Commerce Image Editing</option>
                    <option>Apparel & Ghost Mannequin</option>
                    <option>Automotive Photo Editing</option>
                    <option>Clipping Path & Masking</option>
                    <option>Fashion & Portrait Retouching</option>
                    <option>Real Estate Photo Editing</option>
                    <option>Creative Compositing</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                    <Clock className="inline w-3.5 h-3.5 mr-1" /> Time Slot
                  </label>
                  <select
                    value={form.preferredTime}
                    onChange={(e) => setForm({ ...form, preferredTime: e.target.value })}
                    className="digi-input"
                  >
                    <option>09:00 AM</option>
                    <option>11:00 AM</option>
                    <option>02:00 PM</option>
                    <option>04:30 PM</option>
                    <option>07:00 PM</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
                  Project Notes
                </label>
                <textarea
                  rows={3}
                  placeholder="Share estimated monthly volume, turnaround goals, or workflow questions..."
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  className="digi-input resize-none"
                />
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full">
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Booking session...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" /> Book Now
                  </>
                )}
              </button>
              {process.env.NEXT_PUBLIC_DEMO_BOOKING_URL ? (
                <a
                  href={process.env.NEXT_PUBLIC_DEMO_BOOKING_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-center text-xs text-accent hover:underline pt-1"
                >
                  Or pick a live slot directly on our calendar →
                </a>
              ) : null}
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export function ServiceEnquiryModal({ open, onClose, serviceName = '', sourcePage = '/' }) {
  const { toast } = useToast();
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'service_popup',
          name: form.name,
          email: form.email,
          service: serviceName,
          message: form.message,
          sourcePage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send message.');
      toast({
        title: 'Message Sent!',
        description: `Our ${serviceName || 'editing'} team will reply within 2 hours.`,
      });
      setForm({ name: '', email: '', message: '' });
      onClose();
    } catch (err) {
      toast({ title: 'Submission error', description: err.message, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Get started with ${serviceName}`}
    >
      <div className="relative w-full max-w-md rounded-[24px] bg-bg-card border border-slate-400/20 p-6 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-5 right-5 w-9 h-9 rounded-lg bg-bg-surface border border-slate-400/15 flex items-center justify-center text-text-secondary hover:text-coral transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <span className="section-label">Quick Project Enquiry</span>
        <h3 className="font-display text-2xl font-bold text-text-primary mt-1">
          Get Started{serviceName ? ` — ${serviceName}` : ''}
        </h3>
        <p className="text-sm text-text-secondary mt-1 mb-5">
          Tell us about your images and receive a tailored quote within 2 hours.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
              Your Name *
            </label>
            <input
              required
              type="text"
              placeholder="Your Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="digi-input"
            />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
              Your Email *
            </label>
            <input
              required
              type="email"
              placeholder="you@company.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="digi-input"
            />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
              Your Message *
            </label>
            <textarea
              required
              rows={4}
              placeholder="Describe your image volume, editing requirements, and target turnaround..."
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="digi-input resize-none"
            />
          </div>
          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {submitting ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      </div>
    </div>
  );
}
