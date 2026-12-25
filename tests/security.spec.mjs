import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ADMIN_ENDPOINTS = [
  '/api/admin/overview',
  '/api/admin/orders',
  '/api/admin/trials',
  '/api/admin/enquiries',
  '/api/admin/pricing',
  '/api/admin/services',
  '/api/admin/customers',
  '/api/admin/settings',
  '/api/admin/content?resource=admins',
];

test.describe('Phase 11 — Security, RBAC, Upload & Reliability Audit Tests', () => {
  test('S1: Security headers present & X-Powered-By removed; no credentials leaked on /admin/login', async ({ request }) => {
    const homeRes = await request.get('/');
    expect(homeRes.status()).toBe(200);
    const headers = homeRes.headers();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['permissions-policy']).toContain('camera=()');
    expect(headers['x-powered-by']).toBeUndefined();

    const apiRes = await request.get('/api/health');
    expect(apiRes.status()).toBe(200);
    expect(apiRes.headers()['cache-control']).toContain('no-store');
    const health = await apiRes.json();
    expect(health.ok).toBe(true);
    expect(health.dbState).toBe('connected');

    // Confirm no hardcoded credentials appear on login page HTML
    const loginHtml = await (await request.get('/admin/login')).text();
    expect(loginHtml).not.toContain('Admin@Digi52026!');
    expect(loginHtml).not.toContain('Orders@Digi52026!');
    expect(loginHtml).not.toContain('Editor@Digi52026!');
  });

  test('S2: Every admin endpoint rejects unauthenticated callers with 401', async ({ request }) => {
    for (const ep of ADMIN_ENDPOINTS) {
      const res = await request.get(ep);
      expect(res.status(), `Expected 401 on unauthenticated GET ${ep}`).toBe(401);
    }
  });

  test('S3: RBAC enforcement — editor & order_manager cannot bypass backend permissions', async ({ playwright }) => {
    // 1. Editor login
    const editorCtx = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:3000' });
    const edLogin = await editorCtx.post('/api/admin/auth/login', {
      data: { email: 'editor@digi5studios.com', password: 'Editor@Digi52026!' },
    });
    expect(edLogin.status()).toBe(200);

    // Editor CAN read services & content
    expect((await editorCtx.get('/api/admin/services')).status()).toBe(200);
    expect((await editorCtx.get('/api/admin/content?resource=faqs')).status()).toBe(200);

    // Editor MUST receive 403 on orders, trials, pricing writes, settings writes, admin management
    expect((await editorCtx.get('/api/admin/orders')).status()).toBe(403);
    expect((await editorCtx.get('/api/admin/trials')).status()).toBe(403);
    expect((await editorCtx.get('/api/admin/content?resource=admins')).status()).toBe(403);
    expect(
      (await editorCtx.put('/api/admin/settings', { data: { brandName: 'Hacked' } })).status()
    ).toBe(403);
    expect(
      (
        await editorCtx.post('/api/admin/pricing', {
          data: { name: 'Fake', categoryId: '507f1f77bcf86cd799439011', unitPrice: '0.01' },
        })
      ).status()
    ).toBe(403);
    await editorCtx.dispose();

    // 2. Order Manager login
    const omCtx = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:3000' });
    const omLogin = await omCtx.post('/api/admin/auth/login', {
      data: { email: 'orders@digi5studios.com', password: 'Orders@Digi52026!' },
    });
    expect(omLogin.status()).toBe(200);
    expect((await omCtx.get('/api/admin/orders')).status()).toBe(200);
    expect((await omCtx.get('/api/admin/trials')).status()).toBe(200);
    expect((await omCtx.get('/api/admin/content?resource=admins')).status()).toBe(403);
    expect((await omCtx.put('/api/admin/settings', { data: { brandName: 'Hacked' } })).status()).toBe(403);

    // Invalid ObjectId returns 400 (never 500 CastError)
    expect(
      (await omCtx.patch('/api/admin/orders/not-a-valid-id', { data: { status: 'completed' } })).status()
    ).toBe(400);
    await omCtx.dispose();
  });

  test('S4: CSRF cross-origin protection blocks spoofed Origin headers with 403', async ({ request }) => {
    const res = await request.post('/api/enquiries', {
      headers: { Origin: 'https://evil-attacker.example.com' },
      data: { name: 'Attacker', email: 'a@evil.com', message: 'CSRF test' },
    });
    expect(res.status()).toBe(403);
  });

  test('S5: Upload hardening — blocks spoofed magic bytes, blocks SVG XSS, enforces signed URLs & path traversal protection', async ({ request }) => {
    // 1. Spoofed JPEG (HTML/script bytes with .jpg extension)
    const spoofRes = await request.post('/api/uploads', {
      multipart: {
        kind: 'trial',
        files: {
          name: 'spoofed.jpg',
          mimeType: 'image/jpeg',
          buffer: Buffer.from('<html><script>alert(1)</script></html>'),
        },
      },
    });
    expect(spoofRes.status()).toBe(400);
    expect((await spoofRes.json()).error).toMatch(/signature/i);

    // 2. SVG upload blocked (Stored XSS prevention)
    const svgRes = await request.post('/api/uploads', {
      multipart: {
        kind: 'reference',
        files: {
          name: 'xss.svg',
          mimeType: 'image/svg+xml',
          buffer: Buffer.from('<svg onload="alert(1)"></svg>'),
        },
      },
    });
    expect(svgRes.status()).toBe(400);

    // 3. Path traversal blocked
    const travRes = await request.get('/api/uploads/..%2F..%2Fpackage.json');
    expect([400, 401, 403, 404]).toContain(travRes.status());

    // 4. Legitimate JPEG upload returns signed URL; unsigned direct access is 401; signed URL is 200 with sandbox CSP
    const realImg = fs.readFileSync(
      path.resolve(process.cwd(), 'public', 'images', 'showcase', 'ecommerce-after.jpg')
    );
    const validUpload = await request.post('/api/uploads', {
      multipart: {
        kind: 'trial',
        files: {
          name: 'valid-security-check.jpg',
          mimeType: 'image/jpeg',
          buffer: realImg,
        },
      },
    });
    expect(validUpload.status()).toBe(201);
    const uploaded = (await validUpload.json()).files[0];
    expect(uploaded.url).toContain('sig=');

    const unsignedPath = uploaded.url.split('?')[0];
    const unauthFileRes = await request.get(unsignedPath);
    expect(unauthFileRes.status()).toBe(401);

    const signedFileRes = await request.get(uploaded.url);
    expect(signedFileRes.status()).toBe(200);
    expect(signedFileRes.headers()['content-security-policy']).toContain('sandbox');
    expect(signedFileRes.headers()['x-content-type-options']).toBe('nosniff');
  });

  test('S6: Reliability — server-side pricing validation, duplicate order idempotency & concurrency', async ({ request }) => {
    const pricingRes = await request.get('/api/pricing');
    expect(pricingRes.status()).toBe(200);
    const { categories } = await pricingRes.json();
    const firstItem = categories[0].items[0]; // Color correction ($0.20)

    // Invalid URL scheme (javascript:) rejected
    const badUrlRes = await request.post('/api/orders', {
      data: {
        items: [{ pricingId: firstItem._id, quantity: 5 }],
        imageLinks: ['javascript:alert(1)'],
        customer: { name: 'Bad Link', email: 'bad@example.com' },
      },
    });
    expect(badUrlRes.status()).toBe(400);

    // Duplicate order submission with identical idempotencyKey + tampered client price ignored
    const idemKey = `idem_qa_${Date.now()}`;
    const orderPayload = {
      idempotencyKey: idemKey,
      items: [{ pricingId: firstItem._id, quantity: 15, unitPrice: '0.01' }],
      estimatedTotal: '0.15',
      customer: { name: 'Idempotency Client', email: 'idem@example.com' },
    };

    const firstOrderRes = await request.post('/api/orders', { data: orderPayload });
    expect(firstOrderRes.status()).toBe(201);
    const firstOrder = await firstOrderRes.json();
    // Server recalculated 15 * $0.20 = $3.00 (ignored tampered 0.01 / 0.15)
    expect(firstOrder.order.estimatedTotal).toBe('3.00');

    const dupOrderRes = await request.post('/api/orders', { data: orderPayload });
    expect(dupOrderRes.status()).toBe(200);
    const dupOrder = await dupOrderRes.json();
    expect(dupOrder.duplicate).toBe(true);
    expect(dupOrder.order.orderNumber).toBe(firstOrder.order.orderNumber);

    // Concurrent read reliability
    const concurrent = await Promise.all([
      request.get('/api/health'),
      request.get('/api/pricing'),
      request.get('/api/pricing'),
      request.get('/api/health'),
      request.get('/sitemap.xml'),
    ]);
    for (const r of concurrent) {
      expect(r.status()).toBe(200);
    }
  });

  test('S7: Visual regression check — WhatsApp FAB does not overlap sticky promo bar CTA on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(450);

    const waBox = await page.locator('#whatsapp').boundingBox();
    const promoCta = page.locator('a[href="/free-trial"]').filter({ hasText: /Start your free trial/i }).last();
    const ctaBox = await promoCta.boundingBox();

    expect(waBox).toBeTruthy();
    expect(ctaBox).toBeTruthy();
    // WhatsApp FAB bottom edge must sit strictly above the sticky promo CTA top edge
    expect(waBox.y + waBox.height).toBeLessThanOrEqual(ctaBox.y + 4);
  });
});
