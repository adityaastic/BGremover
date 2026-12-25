import mongoose from 'mongoose';

const BlogPostSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    excerpt: { type: String, required: true },
    content: { type: String, required: true },
    category: { type: String, required: true, index: true },
    tags: [{ type: String }],
    coverImage: { type: String, default: '/images/showcase/ecommerce-after.jpg' },
    authorName: { type: String, default: 'Digi5 Editorial Team' },
    readingTimeMinutes: { type: Number, default: 5 },
    status: { type: String, enum: ['published', 'draft'], default: 'published', index: true },
    publishedAt: { type: Date, default: Date.now, index: true },
    seo: {
      metaTitle: { type: String, default: '' },
      metaDescription: { type: String, default: '' },
    },
  },
  { timestamps: true, collection: 'BlogPosts' }
);

export default mongoose.models.BlogPost || mongoose.model('BlogPost', BlogPostSchema);
