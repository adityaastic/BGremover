export const metadata = {
  title: 'Privacy Policy',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-6">
      <div className="space-y-2">
        <p className="section-label">Legal</p>
        <h1 className="font-display font-bold text-3xl text-text-primary">Privacy Policy</h1>
        <p className="text-xs font-mono text-text-muted">TSW Auto AI</p>
      </div>

      <div className="studio-panel p-6 sm:p-8 space-y-4 text-sm text-text-secondary leading-relaxed">
        <p>
          TSW Auto AI processes car and motorcycle images you upload using our local AI
          background removal engine. We do not send your vehicle images to third-party AI APIs.
        </p>
        <p>
          Account information (name, email, optional dealership details) and your saved projects are
          stored securely so you can resume editing, organize Working and Completed projects, and
          download processed images.
        </p>
        <p>
          You can delete any project at any time from My Projects, which removes the project record
          and associated stored assets.
        </p>
      </div>
    </div>
  );
}
