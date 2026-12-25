'use client';

import { useState } from 'react';
import { Loader2, Send, CheckCircle2, AlertCircle, Mail } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

export default function ContactPage() {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'contact',
          name,
          email,
          company,
          message,
          sourcePage: '/contact',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send message.');
      setSubmitted(true);
      setName('');
      setEmail('');
      setCompany('');
      setMessage('');
      toast({ title: 'Message sent — we will get back to you shortly.' });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-bg-subtle min-h-[calc(100vh-4rem)]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-8">
        <div className="space-y-2">
          <p className="section-label">Support</p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl text-text-primary">
            Contact Us
          </h1>
          <p className="text-sm text-text-secondary max-w-xl">
            Questions about TSW Auto AI, dealership volume usage, or custom studio backgrounds?
            Send us a note.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="studio-panel p-6 sm:p-8 space-y-5">
          {error ? (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          ) : null}

          {submitted ? (
            <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Thank you. Your message has been received by the TSW Auto AI team.
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="contactName" className="block text-xs text-text-secondary mb-1.5">
                Name
              </label>
              <input
                id="contactName"
                required
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="studio-input"
              />
            </div>
            <div>
              <label htmlFor="contactEmail" className="block text-xs text-text-secondary mb-1.5">
                Email
              </label>
              <input
                id="contactEmail"
                required
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="studio-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="contactCompany" className="block text-xs text-text-secondary mb-1.5">
              Dealership / Business <span className="text-text-muted">(optional)</span>
            </label>
            <input
              id="contactCompany"
              type="text"
              placeholder="Dealership or studio name"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="studio-input"
            />
          </div>

          <div>
            <label htmlFor="contactMessage" className="block text-xs text-text-secondary mb-1.5">
              Message
            </label>
            <textarea
              id="contactMessage"
              required
              rows={5}
              placeholder="How can we help?"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="studio-input resize-y"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <span className="inline-flex items-center gap-2 text-xs text-text-muted">
              <Mail className="w-3.5 h-3.5 text-accent" />
              Responses typically within 1 business day
            </span>
            <button type="submit" disabled={loading} className="btn-primary">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {loading ? 'Sending...' : 'Send Message'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
