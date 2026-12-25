import Link from 'next/link';
import { UploadCloud, Layers, ShieldCheck, Download, Check, ChevronRight, FileImage } from 'lucide-react';

export const metadata = {
  title: 'How It Works — 24-Hour Photo Editing Pipeline',
  description:
    'Step-by-step overview of Digi5 Studios 24-hour image editing workflow, supported RAW/PSD/TIFF formats, secure SFTP/cloud delivery, and 3-tier QC.',
  alternates: { canonical: '/how-it-works' },
};

const PIPELINE = [
  {
    icon: UploadCloud,
    step: 'STEP 01',
    title: 'Upload or link your raw files',
    desc: 'Submit via our web Order Builder, Free Trial uploader, Google Drive, Dropbox, WeTransfer, or dedicated private SFTP folder.',
  },
  {
    icon: Layers,
    step: 'STEP 02',
    title: 'Manual retouching in Photoshop',
    desc: 'Dedicated specialists follow your exact style guide — clipping paths, ghost mannequin, skin frequency separation, HDR, or showroom swaps.',
  },
  {
    icon: ShieldCheck,
    step: 'STEP 03',
    title: '3-stage quality control',
    desc: 'Senior QC leads inspect edges at 200% magnification, check sRGB/CMYK profiles, verify pixel dimensions, and confirm shadow consistency.',
  },
  {
    icon: Download,
    step: 'STEP 04',
    title: 'On-time 24-hour delivery',
    desc: 'Download publication-ready JPG, transparent PNG, layered PSD, or TIFF assets with free revisions if anything needs tweaking.',
  },
];

const FORMATS = ['RAW (CR2, NEF, ARW, DNG)', 'PSD (Layered Photoshop)', 'TIFF (8-bit / 16-bit)', 'PNG (Transparent)', 'JPEG (High Quality)', 'WEBP'];

export default function HowItWorksPage() {
  return (
    <div className="hero-ambient pb-24">
      <section className="pt-12 pb-12 text-center">
        <div className="max-w-container mx-auto px-6">
          <span className="pill-badge mb-5">24-Hour Production Pipeline</span>
          <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-[-0.03em] text-text-primary">
            How Digi5 Studios <span className="text-accent">works</span>
          </h1>
          <p className="text-text-secondary text-base sm:text-lg mt-4 max-w-2xl mx-auto">
            From raw studio capture to marketplace-ready assets in 24 hours — with zero software
            lock-in or monthly subscription fees.
          </p>
        </div>
      </section>

      <section className="pb-16">
        <div className="max-w-container mx-auto px-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {PIPELINE.map((p) => {
            const Icon = p.icon;
            return (
              <div key={p.step} className="digi-card p-6 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-xs text-accent">{p.step}</span>
                  <span className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/25 flex items-center justify-center text-accent">
                    <Icon className="w-5 h-5" />
                  </span>
                </div>
                <h2 className="font-display font-bold text-lg text-text-primary">{p.title}</h2>
                <p className="text-sm text-text-secondary mt-2 leading-relaxed">{p.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="py-16 bg-[#080C15] border-y border-slate-400/10">
        <div className="max-w-container mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="digi-card p-7">
            <span className="section-label inline-flex items-center gap-1.5">
              <FileImage className="w-3.5 h-3.5" /> Supported File Formats
            </span>
            <h2 className="font-display font-bold text-2xl text-text-primary mt-2 mb-4">
              Send any studio format, receive exact specs
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FORMATS.map((f) => (
                <div key={f} className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-bg-surface border border-slate-400/10 text-sm text-text-primary">
                  <Check className="w-4 h-4 text-accent shrink-0" /> {f}
                </div>
              ))}
            </div>
          </div>

          <div className="digi-card p-7">
            <span className="section-label">Delivery Channels</span>
            <h2 className="font-display font-bold text-2xl text-text-primary mt-2 mb-4">
              Flexible transfer for any team size
            </h2>
            <ul className="space-y-3 text-sm text-text-secondary">
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-accent shrink-0 mt-1" />
                <span><strong className="text-text-primary">Direct Web Uploader:</strong> Fast drag-and-drop for trials and quick orders.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-accent shrink-0 mt-1" />
                <span><strong className="text-text-primary">Cloud Folders:</strong> Share Google Drive, Dropbox, OneDrive, or WeTransfer links seamlessly.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-accent shrink-0 mt-1" />
                <span><strong className="text-text-primary">Private SFTP / FTP:</strong> Automated watch-folders for high-volume daily pipelines (1,000+ images/day).</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-accent shrink-0 mt-1" />
                <span><strong className="text-text-primary">Rush Options:</strong> 6-hour and 12-hour express lanes available for urgent product drops.</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="pt-16">
        <div className="max-w-container mx-auto px-6 text-center">
          <h2 className="font-display font-bold text-3xl text-text-primary">
            Ready to test our workflow?
          </h2>
          <p className="text-text-secondary mt-2 max-w-xl mx-auto">
            Start with 3 free images or configure a custom order directly in our Pricing Builder.
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-6">
            <Link href="/free-trial" className="btn-primary">
              Start Free Trial <ChevronRight className="w-4 h-4" />
            </Link>
            <Link href="/pricing-order" className="btn-outline">
              Build Custom Order <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
