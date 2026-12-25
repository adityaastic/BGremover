export const metadata = {
  title: 'Privacy Policy',
  description: 'How A&M Digi5 Studios Pvt Ltd protects client data, uploaded imagery, and cookies.',
  alternates: { canonical: '/privacy-policy' },
};

export default function PrivacyPolicyPage() {
  return (
    <div className="hero-ambient pb-24">
      <article className="max-w-3xl mx-auto px-6 pt-12 space-y-6">
        <span className="pill-badge">Data Protection &amp; NDA</span>
        <h1 className="font-display font-bold text-4xl text-text-primary">Privacy Policy</h1>
        <p className="text-xs font-mono text-text-muted">
          Last Updated: January 1, 2026 · A&amp;M Digi5 Studios Pvt Ltd
        </p>

        <div className="digi-card p-7 sm:p-9 space-y-6 text-sm text-text-secondary leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-text-primary">1. Information We Collect</h2>
            <p>
              When you submit a Free Trial, Custom Order, Demo Booking, or Enquiry, we collect your
              name, email address, optional company/phone details, project instructions, and the
              image files or cloud links you explicitly provide.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-text-primary">2. Uploaded Image Handling &amp; Retention</h2>
            <p>
              Uploaded trial images and order reference files are stored solely to fulfill your
              retouching request and quality-control review. Files are retained for up to 30 days
              after delivery to support revisions, or deleted immediately upon client request. We
              never use client photographs to train third-party AI models.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-text-primary">3. Cookies &amp; Session Storage</h2>
            <p>
              We use essential browser storage to preserve your Order Builder progress between steps
              and HTTP-only cookies for secure administrative authentication. You may update your
              cookie preference at any time via your browser settings.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-text-primary">4. Data Rights &amp; Contact</h2>
            <p>
              You may request access, export, correction, or permanent erasure of your personal data
              and uploaded assets by emailing{' '}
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
