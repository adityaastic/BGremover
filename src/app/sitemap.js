import { getActiveServices, getBlogPosts } from '@/lib/data';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export default async function sitemap() {
  const staticRoutes = [
    '',
    '/pricing-order',
    '/free-trial',
    '/case-studies',
    '/about',
    '/how-it-works',
    '/faq',
    '/blog',
    '/outsource-photo-editing',
    '/pixelz-alternative',
    '/human-vs-ai-editing',
    '/contact',
    '/terms',
    '/privacy-policy',
  ];

  const [services, posts] = await Promise.all([
    getActiveServices().catch(() => []),
    getBlogPosts().catch(() => []),
  ]);

  const now = new Date();
  return [
    ...staticRoutes.map((route) => ({
      url: `${SITE_URL}${route}`,
      lastModified: now,
      changeFrequency: route === '' ? 'weekly' : 'monthly',
      priority: route === '' ? 1.0 : 0.8,
    })),
    ...services.map((s) => ({
      url: `${SITE_URL}/${s.slug}`,
      lastModified: s.updatedAt ? new Date(s.updatedAt) : now,
      changeFrequency: 'monthly',
      priority: 0.9,
    })),
    ...posts.map((p) => ({
      url: `${SITE_URL}/blog/${p.slug}`,
      lastModified: p.updatedAt ? new Date(p.updatedAt) : now,
      changeFrequency: 'monthly',
      priority: 0.7,
    })),
  ];
}
