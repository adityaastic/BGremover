import { BookOpen } from 'lucide-react';
import BlogClient from '@/components/BlogClient';
import { getBlogPosts } from '@/lib/data';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Photo Editing Blog & E-Commerce Post-Production Guides',
  description:
    'Technical guides on ghost mannequin photography, human vs AI retouching, Amazon/Shopify image specs, automotive showrooms, and real estate HDR.',
  alternates: { canonical: '/blog' },
};

export default async function BlogPage() {
  const posts = await getBlogPosts();

  return (
    <div className="hero-ambient pb-24">
      <section className="pt-12 pb-10 text-center">
        <div className="max-w-container mx-auto px-6">
          <span className="pill-badge mb-5">
            <BookOpen className="w-3.5 h-3.5" /> Insights &amp; Playbooks
          </span>
          <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-[-0.03em] text-text-primary">
            Post-Production <span className="text-accent">Blog</span>
          </h1>
          <p className="text-text-secondary text-base sm:text-lg mt-4 max-w-2xl mx-auto">
            Practical guides from our 250+ retouchers on e-commerce imagery, studio workflows, and
            visual merchandising.
          </p>
        </div>
      </section>

      <section>
        <div className="max-w-container mx-auto px-6">
          <BlogClient posts={posts} />
        </div>
      </section>
    </div>
  );
}
