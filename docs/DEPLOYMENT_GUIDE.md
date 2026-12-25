# Production Deployment Guide

> **Note**: Do NOT deploy publicly until all credentials in `docs/ENVIRONMENT_VARIABLES.md` are provisioned and stakeholder approval is given.

---

## Option A: Managed Node.js VPS / Docker (Recommended for Local or Cloud Storage)

### 1. Server Requirements
- Ubuntu 22.04+ / Debian 12+ with **Node.js 20 LTS or 24 LTS**
- Reverse proxy: **Nginx** or **Caddy** with Let's Encrypt HTTPS TLS
- **MongoDB Atlas** (recommended) or MongoDB 7/8 with authentication enabled
- Process manager: **PM2** (`npm i -g pm2`)

### 2. Build & Provision
```bash
# Clone repository and install exact production deps
npm ci

# Set production environment variables in .env.production (never commit)
# Ensure JWT_SECRET, UPLOAD_SIGNING_SECRET, MONGODB_URI, NEXT_PUBLIC_SITE_URL are set

# Build production bundle
NODE_ENV=production npm run build

# Seed catalog data (in NODE_ENV=production, skips dev admin accounts safely)
NODE_ENV=production npm run seed

# Provision your production Super Admin securely
ADMIN_EMAIL="owner@yourdomain.com" \
ADMIN_PASSWORD="Use-A-Strong-16+Char-Password!" \
ADMIN_NAME="Studio Owner" \
ADMIN_ROLE="super_admin" \
node scripts/create-admin.mjs
```

### 3. Start with PM2
```bash
pm2 start npm --name "digi5-studios" -- start
pm2 save
pm2 startup
```

### 4. Nginx Reverse Proxy Snippet
```nginx
server {
    listen 443 ssl http2;
    server_name digi5studios.com www.digi5studios.com;
    client_max_body_size 55M; # matches 50MB reference upload limit

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## Option B: Vercel (Serverless)

1. Push repository to GitHub/GitLab (verify `.env.local` and `uploads/` are gitignored).
2. Import project in Vercel.
3. Configure all required Environment Variables in Vercel Project Settings:
   - **Required**: `NEXT_PUBLIC_SITE_URL`, `MONGODB_URI`, `JWT_SECRET`, `UPLOAD_SIGNING_SECRET`
   - **Required for uploads on serverless**: `STORAGE_PROVIDER=cloudinary` (with `CLOUDINARY_*`) OR `STORAGE_PROVIDER=s3` (with `S3_*`) — *do NOT use `STORAGE_PROVIDER=local` on ephemeral serverless disks*.
   - **Optional**: `EMAIL_PROVIDER=resend` + `RESEND_API_KEY` + `EMAIL_FROM` + `ADMIN_NOTIFICATION_EMAIL`.
4. Run catalog seeding and admin creation once from your workstation against the production `MONGODB_URI`:
   ```bash
   NODE_ENV=production npm run seed
   ADMIN_EMAIL="owner@yourdomain.com" ADMIN_PASSWORD="..." node scripts/create-admin.mjs
   ```
5. Deploy and verify `GET https://yourdomain.com/api/health` returns `"ok": true`.
