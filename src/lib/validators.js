import { z } from 'zod';

export const urlLineRegex = /^(https?:\/\/|ftp:\/\/)[^\s]+$/i;

const safeUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((u) => /^(https?:\/\/|ftp:\/\/)/i.test(u), {
    message: 'Only http://, https://, or ftp:// links are allowed.',
  });

export function extractValidLinks(rawText = '') {
  if (!rawText || typeof rawText !== 'string') return [];
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => urlLineRegex.test(line))
    .slice(0, 50);
}

export const orderItemInputSchema = z.object({
  pricingId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid pricing ID.'),
  quantity: z.coerce.number().int().min(1).max(1000000),
});

export const createOrderSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
  items: z.array(orderItemInputSchema).min(1, 'Please select at least one service.').max(50),
  specifications: z
    .object({
      freeExtras: z.array(z.string().max(120)).max(10).default(['Cropping & alignment', 'Image resizing to specs']),
      presetSize: z.string().max(120).default('Custom size...'),
      widthPx: z.string().max(20).optional().default(''),
      heightPx: z.string().max(20).optional().default(''),
      dpi: z.string().max(80).default('72 DPI (web / screen)'),
      outputFormat: z.string().max(80).default('JPG (high quality)'),
      maxFileSize: z.string().max(80).default('No limit'),
      colorSpace: z.string().max(80).default('sRGB (standard web)'),
      backgroundType: z.string().max(80).default('White (#FFFFFF)'),
      backgroundHex: z.string().max(20).default('#FFFFFF'),
      additionalNotes: z.string().max(4000).optional().default(''),
    })
    .default({}),
  imageLinks: z.array(safeUrlSchema).max(50).optional().default([]),
  referenceFileIds: z
    .array(z.string().regex(/^[0-9a-fA-F]{24}$/))
    .max(10)
    .optional()
    .default([]),
  customer: z.object({
    name: z.string().trim().min(2, 'Please enter your name.').max(120),
    email: z.string().trim().email('Please enter a valid email address.').max(180),
    company: z.string().trim().max(160).optional().default(''),
    phone: z.string().trim().max(40).optional().default(''),
    specialInstructions: z.string().trim().max(4000).optional().default(''),
  }),
});

export const createTrialSchema = z.object({
  customerName: z.string().trim().min(2, 'Please enter your name.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  company: z.string().trim().max(160).optional().default(''),
  monthlyVolume: z.string().trim().max(80).optional().default(''),
  serviceInterest: z.string().trim().max(120).optional().default('General Photo Editing'),
  instructions: z.string().trim().max(4000).optional().default(''),
  pastedLinks: z.array(safeUrlSchema).max(20).optional().default([]),
  uploadedFileIds: z
    .array(z.string().regex(/^[0-9a-fA-F]{24}$/))
    .max(3, 'Maximum 3 files allowed per trial.')
    .optional()
    .default([]),
  sourcePage: z.string().trim().max(120).optional().default('/free-trial'),
});

export const createEnquirySchema = z.object({
  type: z.enum(['contact', 'demo_booking', 'service_popup', 'newsletter']).default('contact'),
  name: z.string().trim().min(2, 'Please enter your name.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  company: z.string().trim().max(160).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  service: z.string().trim().max(120).optional().default(''),
  preferredDate: z.string().trim().max(60).optional().default(''),
  preferredTime: z.string().trim().max(60).optional().default(''),
  timezone: z.string().trim().max(80).optional().default(''),
  message: z.string().trim().max(4000).optional().default(''),
  sourcePage: z.string().trim().max(120).optional().default('/'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required.').max(180),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
});

export const adminOrderPatchSchema = z.object({
  status: z.enum(['new', 'quoted', 'in_production', 'qa_review', 'completed', 'cancelled']).optional(),
  adminNotes: z.string().max(4000).optional(),
});

export const adminTrialPatchSchema = z.object({
  status: z.enum(['pending', 'in_progress', 'qa_review', 'delivered', 'archived']).optional(),
  adminNotes: z.string().max(4000).optional(),
});

export const adminEnquiryPatchSchema = z.object({
  status: z.enum(['new', 'contacted', 'scheduled', 'resolved', 'spam']).optional(),
  adminNotes: z.string().max(4000).optional(),
});

export const adminServicePatchSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  navLabel: z.string().trim().min(2).max(120).optional(),
  badge: z.string().trim().max(80).optional(),
  startingPrice: z.union([z.string(), z.number()]).optional(),
  priceRangeLabel: z.string().trim().max(80).optional(),
  shortDescription: z.string().max(1000).optional(),
  heroHeadline: z.string().max(200).optional(),
  heroHighlight: z.string().max(120).optional(),
  heroSubtitle: z.string().max(1500).optional(),
  showOnHomepage: z.boolean().optional(),
  showInlineTrialForm: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  seo: z
    .object({
      metaTitle: z.string().max(160).optional(),
      metaDescription: z.string().max(320).optional(),
      keywords: z.array(z.string().max(60)).max(20).optional(),
    })
    .optional(),
});
