export const metadata = {
  title: 'Terms & Conditions',
  description: 'Terms of Use and Service Agreement for A&M Digi5 Studios Pvt Ltd.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <div className="hero-ambient pb-24">
      <article className="max-w-3xl mx-auto px-6 pt-12 space-y-6">
        <span className="pill-badge">Legal Documentation</span>
        <h1 className="font-display font-bold text-4xl text-text-primary">Terms &amp; Conditions</h1>
        <p className="text-xs font-mono text-text-muted">
          Effective Date: January 1, 2026 · A&amp;M Digi5 Studios Pvt Ltd
        </p>

        <div className="digi-card p-7 sm:p-9 space-y-6 text-sm text-text-secondary leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-text-primary">1. Scope of Services</h2>
            <p>
              A&amp;M Digi5 Studios Pvt Ltd (&ldquo;Digi5 Studios&rdquo;) provides professional
              commercial photo editing, clipping path, ghost mannequin, retouching, HDR blending,
              and post-production services. By submitting an order or free trial request, you agree
              to these Terms of Use.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-text-primary">2. Pricing &amp; Order Confirmation</h2>
            <p>
              Prices displayed in the interactive Order Builder represent standard starting rates in
              USD. Complex files (e.g., dense jewelry chains, heavy multi-plate compositing, or
              extreme damage repair) are confirmed by a project manager prior to production billing.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-text-primary">3. Turnaround &amp; Revisions</h2>
            <p>
              Standard turnaround is 24 hours from confirmed file receipt unless an express 6-hour
              or 12-hour SLA or high-volume custom schedule is agreed. Revisions matching the
              original brief are provided free of charge.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-text-primary">4. Intellectual Property &amp; Confidentiality</h2>
            <p>
              Clients retain 100% ownership and copyright over all source and edited images. Digi5
              Studios never resells, publishes, or shares client assets without explicit written
              permission. Custom Non-Disclosure Agreements (NDAs) are available upon request.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-text-primary">5. Contact</h2>
            <p>
              For legal or billing questions, email{' '}
              <a href="mailto:reachus@digi5studios.com" className="text-accent underline">
                reachus@digi5studios.com
              </a>
              .
            </p>
          </section>
        </div>
      </article>
    </div>
  );
}
