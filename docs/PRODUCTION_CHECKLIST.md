# Production Readiness Checklist

Complete every item below before enabling public traffic.

## 1. Secrets & Credentials
- [ ] Generate a fresh 64-char hex `JWT_SECRET` (`openssl rand -hex 32`)
- [ ] Generate a separate 64-char hex `UPLOAD_SIGNING_SECRET` (`openssl rand -hex 32`)
- [ ] Confirm `ALLOW_INSECURE_COOKIE=false` (or unset) on HTTPS production
- [ ] Confirm `.env.local` is NEVER committed to git (`.gitignore` excludes it)
- [ ] Rotate any development credentials and delete local dev accounts in production DB
- [ ] Provision initial Super Admin using `node scripts/create-admin.mjs`

## 2. Database (MongoDB Production)
- [ ] Provision MongoDB Atlas (M10+ recommended for production) with TLS enabled
- [ ] Restrict Atlas Network Access IP allowlist (or VPC peering)
- [ ] Enable automated daily snapshots & point-in-time recovery
- [ ] Seed catalog content (services, categories, pricing, FAQs, case studies, settings) with `NODE_ENV=production npm run seed` (skips default admin passwords)

## 3. External Storage (Required for Serverless)
- [ ] Configure `STORAGE_PROVIDER=cloudinary` (`CLOUDINARY_*`) OR `STORAGE_PROVIDER=s3` (`S3_*`)
- [ ] Verify `/api/health` returns `"storage": { "configured": true }`
- [ ] Test a real 3-image trial upload and verify the file persists in Cloudinary/S3 and renders in `/admin`

## 4. Transactional Email & Booking
- [ ] Verify sending domain (SPF, DKIM, DMARC) in Resend
- [ ] Configure `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_NOTIFICATION_EMAIL`
- [ ] Verify `/api/health` returns `"email": { "configured": true }`
- [ ] Optionally set `NEXT_PUBLIC_DEMO_BOOKING_URL` to your live Calendly / Cal.com booking link
- [ ] Confirm WhatsApp number in `/admin` → Website Settings matches your live business WhatsApp

## 5. SEO, Domain & SSL
- [ ] Set `NEXT_PUBLIC_SITE_URL=https://digi5studios.com`
- [ ] Verify HTTPS certificate & HSTS header on custom domain
- [ ] Submit `https://digi5studios.com/sitemap.xml` in Google Search Console
- [ ] Verify `https://digi5studios.com/robots.txt` blocks `/admin` and `/api/admin`

## 6. Monitoring & Operations
- [ ] Configure uptime monitoring against `GET /api/health`
- [ ] Enable structured server log aggregation & error tracking (e.g. Sentry / Datadog)
- [ ] Add Cloudflare WAF or Upstash Redis rate limiting if scaling horizontally across multiple nodes
