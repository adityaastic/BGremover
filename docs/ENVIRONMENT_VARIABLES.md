# Environment Variables Reference

Copy `.env.example` to `.env.local` (development) or configure via your host's secret manager (production). Never commit real secret files to version control.

| Variable | Required? | Default | Description |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | **Yes** | `http://localhost:3000` | Public canonical origin used for sitemap, robots, OpenGraph, and CSRF origin checks. |
| `MONGODB_URI` | **Yes** | `mongodb://127.0.0.1:27017/digi5_studios` | MongoDB connection string (use Atlas `mongodb+srv://` with TLS in production). |
| `JWT_SECRET` | **Yes (Prod)** | *(throws in prod)* | Minimum 32-character random secret for signing Admin JWT cookies (`openssl rand -hex 32`). |
| `UPLOAD_SIGNING_SECRET` | Recommended | Falls back to `JWT_SECRET` | Dedicated 32+ char secret for HMAC-SHA256 signed local upload URLs. |
| `SESSION_COOKIE_NAME` | No | `digi5_admin_session` | Cookie name for admin sessions. |
| `ALLOW_INSECURE_COOKIE` | No | `false` | Set `true` ONLY when testing `npm run start` over plain HTTP `localhost`. Must be `false` in HTTPS production. |
| `STORAGE_PROVIDER` | **Yes** | `local` | `cloudinary`, `s3`, or `local`. Serverless platforms must use `cloudinary` or `s3`. |
| `LOCAL_UPLOAD_DIR` | When `local` | `uploads` | Local directory for uploaded files when `STORAGE_PROVIDER=local`. |
| `CLOUDINARY_CLOUD_NAME` | When `cloudinary` | — | Cloudinary cloud name. |
| `CLOUDINARY_API_KEY` | When `cloudinary` | — | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | When `cloudinary` | — | Cloudinary API secret. |
| `S3_BUCKET` | When `s3` | — | S3 / Cloudflare R2 / MinIO bucket name. |
| `S3_REGION` | When `s3` | `us-east-1` | Bucket region (`auto` for Cloudflare R2). |
| `S3_ENDPOINT` | Optional (`s3`) | AWS default | Custom S3-compatible endpoint URL (required for R2/MinIO). |
| `S3_ACCESS_KEY_ID` | When `s3` | — | S3 access key ID. |
| `S3_SECRET_ACCESS_KEY` | When `s3` | — | S3 secret access key. |
| `S3_PUBLIC_BASE_URL` | Optional (`s3`) | AWS bucket URL | Public CDN/bucket base URL for returned asset links. |
| `EMAIL_PROVIDER` | Optional | `disabled` | Set to `resend` to enable real transactional order/trial/enquiry emails. |
| `RESEND_API_KEY` | When `resend` | — | Resend API key (`re_...`). |
| `EMAIL_FROM` | When `resend` | — | Verified sender address, e.g., `Digi5 Studios <orders@digi5studios.com>`. |
| `ADMIN_NOTIFICATION_EMAIL` | Optional | — | Studio inbox notified of incoming demo bookings and enquiries. |
| `NEXT_PUBLIC_DEMO_BOOKING_URL` | Optional | — | Optional external calendar scheduling URL (Calendly/Cal.com) shown inside Book Demo modal. |
