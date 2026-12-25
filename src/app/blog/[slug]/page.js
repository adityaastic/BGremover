import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Clock, User, ChevronRight } from 'lucide-react';
import { getBlogPostBySlug, getBlogPosts } from '@/lib/data';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const post = await getBlogPostBySlug(slug);
  if (!post) return { title: 'Article' };
  return {
    title: post.seo?.metaTitle || post.title,
    description: post.seo?.metaDescription || post.excerpt,
    alternates: { canonical: `/blog/${post.slug}` },
  };
}

export default async function BlogArticlePage({ params }) {
  const { slug } = await params;
  const [post, allPosts] = await Promise.all([getBlogPostBySlug(slug), getBlogPosts()]);
  if (!post) notFound();

  const related = allPosts.filter((p) => p.slug !== post.slug).slice(0, 3);
  const paragraphs = (post.content || '').split('\n\n');

  return (
    <div className="hero-ambient pb-24">
      <article className="max-w-3xl mx-auto px-6 pt-10">
        <Link
          href="/blog"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-accent hover:underline mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to all articles
        </Link>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-text-muted mb-3">
          <span className="pill-badge">{post.category}</span>
          <span className="inline-flex items-center gap-1">
            <User className="w-3.5 h-3.5 text-accent" /> {post.authorName}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-accent" /> {post.readingTimeMinutes || 5} min read
          </span>
        </div>

        <h1 className="font-display font-bold text-3xl sm:text-4xl text-text-primary leading-tight">
          {post.title}
        </h1>
        <p className="text-text-secondary text-base sm:text-lg mt-4 leading-relaxed">
          {post.excerpt}
        </p>

        <div className="mt-8 rounded-2xl overflow-hidden border border-slate-400/15 aspect-[16/9] bg-bg-card">
          <img
            src={post.coverImage || '/images/showcase/ecommerce-after.jpg'}
            alt={post.title}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="mt-8 space-y-5 text-text-secondary leading-[1.8] text-[15px] sm:text-base">
          {paragraphs.map((block, idx) => {
            if (block.startsWith('### ')) {
              return (
                <h2
                  key={idx}
                  className="font-display font-bold text-2xl text-text-primary pt-4"
                >
                  {block.replace('### ', '')}
                </h2>
              );
            }
            if (block.includes('\n- ') || block.startsWith('- ') || block.startsWith('1. ')) {
              const lines = block.split('\n');
              return (
                <ul key={idx} className="space-y-2.5 pl-4 border-l-2 border-accent/35">
                  {lines.map((line, i) => (
                    <li key={i} className="text-text-secondary">
                      {line.replace(/^(-|\d+\.)\s*/, '').replace(/\*\*/g, '')}
                    </li>
                  ))}
                </ul>
              );
            }
            return <p key={idx}>{block}</p>;
          })}
        </div>

        {/* Article CTA */}
        <div className="mt-12 digi-card p-7 border-accent/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display font-bold text-xl text-text-primary">
              Try Digi5 Studios on 3 sample images free
            </h3>
            <p className="text-xs sm:text-sm text-text-secondary mt-1">
              24-hour delivery, zero credit card required.
            </p>
          </div>
          <Link href="/free-trial" className="btn-primary shrink-0 text-sm">
            Start Free Trial <ChevronRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Related Posts */}
        {related.length > 0 ? (
          <div className="mt-14 pt-10 border-t border-slate-400/10">
            <h3 className="font-display font-bold text-xl text-text-primary mb-5">
              More from our studio
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {related.map((r) => (
                <Link
                  key={r.slug}
                  href={`/blog/${r.slug}`}
                  className="digi-card p-4 hover:border-accent/40 transition-colors block"
                >
                  <span className="text-[10px] font-mono uppercase text-accent">{r.category}</span>
                  <p className="font-display font-semibold text-sm text-text-primary mt-1.5 line-clamp-2">
                    {r.title}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </article>
    </div>
  );
}
