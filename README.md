# Digi5 Studios — Full-Stack Photo Editing Services Platform

A complete, production-ready commercial photo editing and post-production platform inspired by the publicly observable Digi5 Studios experience, built with **Next.js 15 (App Router, JavaScript)**, **Tailwind CSS**, **MongoDB (Mongoose)**, **Decimal-safe pricing (`decimal.js`)**, **Multi-provider real file storage (`local` / `Cloudinary` / `S3`)**, and a **Role-Based Access Control (RBAC) Admin Dashboard**.

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js** `>= 20.x`
- **MongoDB** `>= 7.0` running locally on `127.0.0.1:27017` (or a MongoDB Atlas URI)

### Installation
```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
copy .env.example .env.local
# Edit .env.local if using MongoDB Atlas, Cloudinary, or S3

# 3. Generate paired Before/After studio showcase assets
npm run gen:assets

# 4. Seed all 16 MongoDB collections (pricing, services, FAQs, case studies, blogs, admin roles)
npm run seed

# 5. Start the development server
npm run dev
```

Open **http://localhost:3000** for the public website and **http://localhost:3000/admin** for the Admin Dashboard.

### Default Seeded Admin Accounts (RBAC)
| Role | Email | Password | Permissions |
|---|---|---|---|
| `super_admin` | `admin@digi5studios.com` | `Admin@Digi52026!` | Full access to all modules, settings & admin users |
| `order_manager` | `orders@digi5studios.com` | `Orders@Digi52026!` | Overview, Orders, Trials, Enquiries, Customers |
| `editor` | `editor@digi5studios.com` | `Editor@Digi52026!` | Services, Testimonials, FAQs, Case Studies, Blogs |

---

## Complete List of Implemented Pages (25 Routes)

### Core & Conversion Workflows
- `/` — Homepage (Hero + interactive before/after slider, 11-brand logo marquee, animated stats counters, 6 service cards with sliders & quick enquiry modal, 4-step workflow, testimonials, trust metrics, CTA strip, sticky promo bar, WhatsApp FAB, Cookie banner)
- `/pricing-order` — Interactive 5-Step Pricing & Order Builder (DB-driven 6 categories / 24 services, add/remove, per-item & bulk quantity update, `decimal.js` live total, Output Specs with marketplace presets/DPI/format/color space/bg color picker/reference file uploader, live cloud link detector, review & MongoDB submission)
- `/free-trial` — Free Trial Upload System (up to 3 images drag-and-drop & browse with XHR upload progress bar, format & 10MB validation, Paste Links tab with Drive/Dropbox/WeTransfer detector, live 24-hour delivery clock, real storage persistence, 7 FAQs)

### Service Detail Pages (8 Pages)
- `/ecommerce-image-editing` (includes embedded inline Free Trial widget)
- `/apparel-image-editing` (Ghost Mannequin focus)
- `/product-photo-editing-and-enhancement`
- `/automotive-photo-editing-services` (Normal Cut vs Complete Cut table)
- `/clipping-path-and-background-removal` (6 complexity tiers)
- `/fashion-and-portrait-editing`
- `/real-estate-photo-editing`
- `/creative-compositing`

### Company, Content, Comparison & Legal Pages
- `/case-studies` — Interactive tabbed client case studies (Kurt Geiger, Sunsets Inc, Fabio De Stefano, Ranch Creative)
- `/about` — Company overview since 2009, stats, awards, NDA security
- `/how-it-works` — 24-hour pipeline, supported formats, SFTP/Cloud channels
- `/faq` — Live searchable FAQ hub across 7 categories (22+ FAQs + JSON-LD)
- `/blog` & `/blog/[slug]` — Category/search filterable blog + sidebar enquiry form + full articles
- `/outsource-photo-editing` — Managed outsourcing landing page & 6-step workflow
- `/pixelz-alternative` — Feature & pricing comparison vs Pixelz
- `/human-vs-ai-editing` — 99.8% human accuracy vs AI tools benchmark
- `/contact` — Contact form & 30-minute Demo scheduler
- `/terms` — Terms & Conditions
- `/privacy-policy` — Privacy Policy
- `/sitemap.xml` & `/robots.txt` — Dynamic Next.js SEO endpoints

### Admin Portal
- `/admin/login` — Secure JWT cookie login
- `/admin` — Full RBAC Admin Dashboard

---

## Database Schema (16 MongoDB Collections)

Defined in `src/models/`:
1. `Users` — Customer user accounts
2. `Customers` — Aggregated CRM profiles (order/trial/enquiry counts & decimal-safe LTV)
3. `ServiceCategories` — Service category taxonomy
4. `Services` — Full service detail pages & SEO metadata
5. `Pricing` — Order builder line items (decimal-safe USD strings)
6. `UploadedFiles` — Persisted file records (`local` | `cloudinary` | `s3`, SHA-256 checksum, MIME, size)
7. `TrialRequests` — Free trial submissions referencing `UploadedFiles` and `Customers`
8. `Orders` — Submitted custom orders with specs, links, reference files, and decimal-safe totals
9. `OrderItems` — Normalized order line items referencing `Orders` and `Pricing`
10. `Testimonials` — Client reviews
11. `FAQs` — Categorized FAQs
12. `CaseStudies` — Client success stories
13. `BlogPosts` — Articles & guides
14. `ContactEnquiries` — Contact messages, service popups & 30-min Demo bookings
15. `AdminUsers` — Admin credentials & RBAC roles
16. `WebsiteSettings` — Global brand settings, homepage copy, SLA banners & SEO defaults

---

## Backend API Documentation

### Public Endpoints
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Verifies MongoDB connection & active storage provider |
| `GET` | `/api/pricing` | Returns active `ServiceCategories` grouped with active `Pricing` items |
| `POST` | `/api/uploads` | Multipart `FormData` upload (`kind=trial` max 3 files / 10MB each; `kind=reference` max 50MB each) |
| `GET` | `/api/uploads/[...path]` | Securely serves locally stored uploaded files with path-traversal protection |
| `POST` | `/api/orders` | Validates payload with Zod, recalculates totals server-side via `decimal.js`, creates `Order` + `OrderItems` + upserts `Customer` |
| `POST` | `/api/trials` | Validates files/links & email, creates `TrialRequest` with 24hr ETA + upserts `Customer` |
| `POST` | `/api/enquiries` | Creates `ContactEnquiry` (`contact` / `demo_booking` / `service_popup`) |

### Admin Endpoints (HTTP-Only JWT Cookie + RBAC Enforced)
| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `POST` | `/api/admin/auth/login` | Public | Authenticates `AdminUser`, sets signed HTTP-only cookie |
| `POST` | `/api/admin/auth/logout` | Public | Clears admin session cookie |
| `GET` | `/api/admin/auth/me` | Auth | Returns current admin session & permissions |
| `GET` | `/api/admin/overview` | `dashboard:view` | KPIs, decimal-safe revenue, recent activity |
| `GET/PATCH/DELETE` | `/api/admin/orders` & `/[id]` | `orders:read/write` | List orders with items/specs, update status, delete |
| `GET/PATCH/DELETE` | `/api/admin/trials` & `/[id]` | `trials:read/write` | List trials with uploaded images, update status |
| `GET/PATCH/DELETE` | `/api/admin/enquiries` & `/[id]` | `enquiries:read/write` | Manage contact enquiries & demo bookings |
| `GET/POST/PATCH/DELETE` | `/api/admin/pricing` & `/[id]` | `pricing:read/write` | Live pricing catalog CRUD |
| `GET/POST/PATCH/DELETE` | `/api/admin/services` & `/[id]` | `services:read/write` | Service detail pages CRUD |
| `GET/PATCH` | `/api/admin/customers` & `/[id]` | `customers:read/write` | CRM customer list & notes |
| `GET/POST/PATCH/DELETE` | `/api/admin/content?resource=...` | `content/admins` | CRUD for `testimonials`, `faqs`, `case-studies`, `blog-posts`, `categories`, `admins` |
| `GET/PUT` | `/api/admin/settings` | `settings:read/write` | Global website settings, homepage sections & SEO |

---

## Environment Configuration & Deployment

See `.env.example` for all supported variables:
- **Database**: Set `MONGODB_URI` to MongoDB Atlas (or self-hosted MongoDB 7/8).
- **Security**: Set a strong 64-char random `JWT_SECRET` in production.
- **Storage**:
  - `STORAGE_PROVIDER=local` — Persists real files to `uploads/` (great for VPS / Docker / single-node deployments).
  - `STORAGE_PROVIDER=cloudinary` — Persists to Cloudinary using `CLOUDINARY_*` keys (ideal for serverless platforms like Vercel).
  - `STORAGE_PROVIDER=s3` — Persists to AWS S3, Cloudflare R2, or MinIO using `S3_*` keys.

### Production Deployment Commands
```bash
npm ci
npm run build
npm run seed   # run once against production DB
npm run start
```

### Automated Playwright QA
```bash
npx playwright test
```

---

## Open-Source Libraries & Licenses
- `next` (`vercel/next.js`) — MIT
- `react` & `react-dom` (`facebook/react`) — MIT
- `tailwindcss` (`tailwindlabs/tailwindcss`) — MIT
- `mongoose` (`Automattic/mongoose`) — MIT
- `decimal.js` (`MikeMcl/decimal.js`) — MIT
- `zod` (`colinhacks/zod`) — MIT
- `jose` (`panva/jose`) — MIT
- `bcryptjs` (`dcodeIO/bcrypt.js`) — MIT
- `lucide-react` (`lucide-icons/lucide`) — ISC
- `sharp` (`lovell/sharp`) — Apache-2.0
- `cloudinary` (`cloudinary/cloudinary_npm`) — MIT
- `@aws-sdk/client-s3` (`aws/aws-sdk-js-v3`) — Apache-2.0
- `@playwright/test` (`microsoft/playwright`) — Apache-2.0
