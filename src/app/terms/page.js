export const metadata = {
  title: 'Terms of Service',
};

export default function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-6">
      <div className="space-y-2">
        <p className="section-label">Legal</p>
        <h1 className="font-display font-bold text-3xl text-text-primary">Terms of Service</h1>
        <p className="text-xs font-mono text-text-muted">TSW Auto AI</p>
      </div>

      <div className="studio-panel p-6 sm:p-8 space-y-4 text-sm text-text-secondary leading-relaxed">
        <p>
          TSW Auto AI provides automated background removal and studio backdrop replacement for
          car and motorcycle imagery.
        </p>
        <p>
          Each new account receives 2 free processed images with downloads up to 500 KB. Additional
          images are tracked at $0.29 per image with full HD export. You retain full ownership of
          all vehicle photographs you upload and export.
        </p>
        <p>
          You agree to upload only imagery you have the right to edit and distribute.
        </p>
      </div>
    </div>
  );
}
