# Security Audit Report — Digi5 Studios Platform

**Audit Date**: December 25, 2026  
**Target Codebase**: `d:\BGremover` (Next.js 15.5.12 App Router, Mongoose/MongoDB, Node.js API Routes)

---

## Executive Summary

A comprehensive white-box security review was performed across authentication, session management, RBAC authorization, file upload handling, MongoDB queries, input validation, CSRF/XSS defenses, HTTP security headers, and secrets hygiene. All Critical, High, and Medium vulnerabilities identified during the initial audit have been remediated and verified via automated Playwright security tests (`tests/security.spec.mjs`).

---

## Findings & Remediations

| ID | Severity | Vulnerability / Gap | Remediation Implemented | File(s) |
|---|---|---|---|---|
| **SEC-01** | **Critical** | Hardcoded admin credentials displayed on `/admin/login` and seeded statically in `scripts/seed.mjs` | Removed credential hint box from `/admin/login`. Disabled default password seeding in `NODE_ENV=production`. Added `scripts/create-admin.mjs` CLI requiring strong 12+ char passwords via env vars. | `src/app/admin/login/page.js`, `scripts/seed.mjs`, `scripts/create-admin.mjs` |
| **SEC-02** | **Critical** | Static fallback JWT secret in `src/lib/auth.js` if `JWT_SECRET` was omitted | Hard fail-closed throw in `NODE_ENV=production` if `JWT_SECRET` is missing or `< 32` chars. Enforced `iss`/`aud` claims and reduced JWT TTL from `7d` to `12h`. Upgraded bcrypt cost to `12`. | `src/lib/auth.js` |
| **SEC-03** | **High** | Stored XSS via `.svg` reference uploads & MIME/extension spoofing on `/api/uploads` | Removed `.svg` from `ALLOWED_REF_EXTENSIONS` and `/api/uploads/[...path]`. Added binary **magic-byte signature verification** (`JPEG`, `PNG`, `WEBP`, `PSD`, `TIFF`, `RAW`, `PDF`, `ZIP`, `ATN`). Enforced `Content-Security-Policy: default-src 'none'; sandbox` & `Content-Disposition: attachment` for non-raster downloads. | `src/lib/storage.js`, `src/app/api/uploads/[...path]/route.js` |
| **SEC-04** | **High** | Unauthenticated access to locally stored client uploads (`/api/uploads/[...path]`) | Added HMAC-SHA256 signed URLs (`?exp=...&sig=...`) using timing-safe comparison (`crypto.timingSafeEqual`). Unsigned requests now require an active DB-verified Admin session or receive `401 Unauthorized`. Increased random filename prefix to 128-bit entropy. | `src/lib/security.js`, `src/lib/storage.js`, `src/app/api/uploads/[...path]/route.js` |
| **SEC-05** | **High** | Missing live DB session revocation check in `requireAdmin()` | `getAdminSession({ verifyInDb: true })` now queries `AdminUser` to verify `isActive === true` and applies the live DB `role` on every admin request so deactivated or demoted users lose access immediately. | `src/lib/auth.js` |
| **SEC-06** | **High** | Mass assignment & NoSQL `$` operator injection on Admin `POST`/`PATCH`/`PUT` endpoints | Added strict field allowlists, Zod validation schemas, `stripMongoOperators()` (strips `$`-prefixed & prototype-pollution keys), and `isValidObjectId()` checks (returns `400` instead of `500 CastError`). | `src/lib/security.js`, `src/lib/validators.js`, `src/app/api/admin/**` |
| **SEC-07** | **High** | Missing rate limiting on login, uploads, orders, trials, and enquiries | Implemented sliding-window IP rate limiter (`checkRateLimit`) with `Retry-After` & `X-RateLimit-*` headers (`10/15m` login, `25/15m` uploads, `15-20/15m` forms). | `src/lib/security.js`, public & auth API routes |
| **SEC-08** | **High** | Missing CSRF origin verification on mutating routes | Implemented `verifySameOrigin()` validating `Origin`/`Referer` against `Host` and `NEXT_PUBLIC_SITE_URL` on all state-changing API routes, paired with `SameSite=Lax` `HttpOnly` `Secure` cookies. | `src/lib/security.js`, all mutating API routes |
| **SEC-09** | **Medium** | Missing HTTP security headers & `X-Powered-By` disclosure | Disabled `poweredByHeader`. Added `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` (prod), and `Cache-Control: no-store` on `/api/*` and `/admin/*`. | `next.config.mjs` |
| **SEC-10** | **Medium** | Regex injection / ReDoS in blog search (`$regex`) & duplicate order race | Escaped search inputs with `escapeRegex()` (max 100 chars). Added sparse unique `idempotencyKey` on `Orders` so duplicate submissions safely return the existing order. Verified uploaded file ownership (`entityId: null`) before linking. | `src/lib/data.js`, `src/models/Order.js`, `src/app/api/orders/route.js`, `src/app/api/trials/route.js` |
| **SEC-11** | **Medium** | Patched Next.js CVE-2025-66478 | Upgraded `next` from `15.2.4` to `15.5.12`. | `package.json` |

---

## Independent Admin Authorization Matrix (Verified Server-Side)

| Endpoint | Unauthenticated | `editor` | `order_manager` | `super_admin` |
|---|---|---|---|---|
| `GET /api/admin/overview` | `401` | `200` | `200` | `200` |
| `GET/PATCH/DELETE /api/admin/orders` | `401` | `403` | `200` | `200` |
| `GET/PATCH/DELETE /api/admin/trials` | `401` | `403` | `200` | `200` |
| `GET/PATCH/DELETE /api/admin/enquiries` | `401` | `403` | `200` | `200` |
| `GET/PATCH /api/admin/customers` | `401` | `403` | `200` | `200` |
| `GET /api/admin/pricing` | `401` | `200` | `200` | `200` |
| `POST/PATCH/DELETE /api/admin/pricing` | `401` | `403` | `403` | `200/201` |
| `GET/POST/PATCH /api/admin/services` | `401` | `200` | `GET 200 / Write 403` | `200` |
| `GET/POST/PATCH/DELETE /api/admin/content?resource=faqs|blogs|...` | `401` | `200` | `403` | `200` |
| `PUT /api/admin/settings` | `401` | `403` | `403` | `200` |
| `GET/POST/PATCH/DELETE /api/admin/content?resource=admins` | `401` | `403` | `403` | `200` |

---

## Remaining Risks & Production Recommendations

1. **In-Memory Rate Limiter**: `src/lib/security.js` uses a per-process sliding window. If deployed across multiple serverless instances (e.g., Vercel Edge/Lambdas) or clustered containers, migrate the rate limit store to **Upstash Redis** or **Cloudflare WAF**.
2. **CSP `'unsafe-inline'` for Styles/Scripts**: Next.js App Router inline hydration scripts require `'unsafe-inline'` unless nonce-based CSP middleware is enabled per request. Consider implementing per-request CSP nonces in `middleware.js` for ultra-strict environments.
3. **Antivirus Scanning on Uploads**: Magic-byte validation blocks format spoofing and SVG XSS; for high-compliance enterprise workloads accepting `.zip`/`.pdf`, add async ClamAV or S3 Malware Protection scanning post-upload.
4. **TLS Termination**: Ensure `ALLOW_INSECURE_COOKIE` is unset or `false` in production behind HTTPS so cookies always carry the `Secure` attribute.
