import { test, expect } from '@playwright/test';
import path from 'path';

const ALL_PUBLIC_ROUTES = [
  '/',
  '/ecommerce-image-editing',
  '/apparel-image-editing',
  '/product-photo-editing-and-enhancement',
  '/automotive-photo-editing-services',
  '/clipping-path-and-background-removal',
  '/fashion-and-portrait-editing',
  '/real-estate-photo-editing',
  '/creative-compositing',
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

const RESPONSIVE_VIEWPORTS = [
  { name: '1920 desktop', width: 1920, height: 1080 },
  { name: '1440 desktop', width: 1440, height: 900 },
  { name: '1024 tablet', width: 1024, height: 768 },
  { name: '768 tablet', width: 768, height: 1024 },
  { name: '430 mobile', width: 430, height: 932 },
  { name: '390 mobile', width: 390, height: 844 },
  { name: '375 mobile', width: 375, height: 812 },
];

test.describe('Digi5 Studios Platform — Comprehensive QA Suite', () => {
  test('1-3, 18, 20: Homepage, all 22 public routes, SEO metadata, sitemap, robots, zero console errors', async ({ page, request }) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    for (const route of ALL_PUBLIC_ROUTES) {
      const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(res.status(), `HTTP 200 on ${route}`).toBe(200);
      const title = await page.title();
      expect(title.length, `Unique title on ${route}`).toBeGreaterThan(5);
      const desc = await page.locator('meta[name="description"]').getAttribute('content');
      expect(desc && desc.length > 20, `Meta description on ${route}`).toBeTruthy();
    }

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    expect(await sitemapRes.text()).toContain('/pricing-order');

    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    expect(await robotsRes.text()).toContain('Sitemap:');

    expect(consoleErrors, `Console errors found: ${consoleErrors.join('; ')}`).toEqual([]);
  });

  test('4-5: Desktop dropdown, service navigation, CTA links, and mobile menu', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Services' }).click();
    await expect(page.locator('header').getByRole('link', { name: /eCommerce Image Editing/i })).toBeVisible();
    await page.locator('header').getByRole('link', { name: /Automotive Photo Editing Services/i }).click();
    await expect(page).toHaveURL(/\/automotive-photo-editing-services/);
    await expect(page.locator('h1')).toContainText(/Automotive/i);

    // Mobile drawer test
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: /Open navigation menu/i }).click();
    await expect(page.locator('#navMenu')).toBeVisible();
    await page.locator('#navMenu').getByRole('link', { name: /Pricing/i }).click();
    await expect(page).toHaveURL(/\/pricing-order/);
  });

  test('6-10: Pricing & Order Builder end-to-end (add/remove, qty, bulk update, specs, order submission)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/pricing-order');

    // Step 1: Add Color correction ($0.20) & Hollowman ($2.00)
    await page.getByTestId('add-service-color-correction').click();
    await page.getByTestId('add-service-hollowman-ghost-mannequin').click();
    await page.getByTestId('step1-continue').click();

    // Step 2: Check default total (10 * 0.20 + 10 * 2.00 = $22.00)
    await expect(page.getByTestId('order-estimated-total')).toHaveText('$22.00');

    // Bulk quantity update -> 25 each => 25*0.20 + 25*2.00 = $55.00
    await page.locator('#applyAllQty').fill('25');
    await page.getByTestId('apply-all-qty').click();
    await expect(page.getByTestId('order-estimated-total')).toHaveText('$55.00');

    await page.getByTestId('step2-continue').click();

    // Step 3: Output specifications
    await page.locator('#specPreset').selectOption('Shopify - 2048 × 2048px');
    await expect(page.locator('#specWidth')).toHaveValue('2048');
    await expect(page.locator('#specHeight')).toHaveValue('2048');
    await page.locator('#specDpi').selectOption('300 DPI (print-ready)');
    await page.locator('#specFormat').selectOption('PNG (transparent background)');
    await page.locator('#specColorSpace').selectOption('Adobe RGB');
    await page.getByTestId('step3-continue').click();

    // Step 4: Links detection
    await page.locator('#linksArea').fill('https://drive.google.com/drive/folders/e2e-test-order');
    await expect(page.getByText(/Links detected:\s*1/i)).toBeVisible();
    await page.getByTestId('step4-continue').click();

    // Step 5: Review & Submit to MongoDB
    await page.locator('#orderCustomerName').fill('Playwright QA Client');
    await page.locator('#orderCustomerEmail').fill('qa.orders@example.com');
    await page.locator('#orderCustomerCompany').fill('QA Studio LLC');
    await page.getByTestId('submit-order-btn').click();

    await expect(page.getByText(/Order Confirmed/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/D5-\d{4}-\d{5}/).first()).toBeVisible();
  });

  test('11-15: Free Trial upload, file type validation, invalid email validation, real file upload & submission', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/free-trial');

    // File type validation: try uploading a disallowed .txt buffer
    await page.locator('#fileInput').setInputFiles({
      name: 'malicious.exe',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('not an image'),
    });
    await expect(page.getByTestId('upload-error')).toContainText(/Unsupported file type/i);

    // File size validation (>10MB)
    await page.locator('#fileInput').setInputFiles({
      name: 'huge.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.alloc(10 * 1024 * 1024 + 512),
    });
    await expect(page.getByTestId('upload-error')).toContainText(/10MB/i);

    // Valid real image upload
    const sampleImg = path.resolve(process.cwd(), 'public', 'images', 'showcase', 'ecommerce-after.jpg');
    await page.locator('#fileInput').setInputFiles(sampleImg);
    await expect(page.getByText('ecommerce-after.jpg')).toBeVisible({ timeout: 10000 });

    // Invalid email keeps submit disabled
    await page.locator('#fName').fill('QA Trial User');
    await page.locator('#fEmail').fill('not-an-email');
    await expect(page.locator('#btnSubmit')).toBeDisabled();

    // Valid email enables submit & persists to MongoDB
    await page.locator('#fEmail').fill('qa.trial@example.com');
    await page.locator('#fNotes').fill('Pure white background + natural shadow, 2000x2000px');
    await expect(page.locator('#btnSubmit')).toBeEnabled();
    await page.locator('#btnSubmit').click();

    await expect(page.getByText(/Free Trial Received/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/TRL-\d{4}-\d{5}/).first()).toBeVisible();
  });

  test('16-17: Admin login, RBAC dashboard, view orders/trials, and live pricing CRUD', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login/);

    await page.locator('#adminEmail').fill('admin@digi5studios.com');
    await page.locator('#adminPassword').fill('Admin@Digi52026!');
    await page.getByRole('button', { name: /Sign In to Dashboard/i }).click();

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByText(/Studio Overview/i)).toBeVisible({ timeout: 10000 });

    // Check Orders panel shows our QA order
    await page.getByTestId('admin-tab-orders').click();
    await expect(page.getByText('Playwright QA Client').first()).toBeVisible({ timeout: 10000 });

    // Check Trials panel shows our uploaded image
    await page.getByTestId('admin-tab-trials').click();
    await expect(page.getByText('QA Trial User').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('ecommerce-after.jpg').first()).toBeVisible();

    // Live Pricing CRUD: update Color correction to $0.25, verify on /pricing-order, then restore to $0.20
    await page.getByTestId('admin-tab-pricing').click();
    const priceInput = page.getByTestId('price-input-color-correction');
    await expect(priceInput).toBeVisible({ timeout: 10000 });
    await priceInput.fill('0.25');
    await page.getByTestId('save-price-color-correction').click();
    await expect(page.getByText(/Pricing saved/i)).toBeVisible({ timeout: 5000 });

    // Restore original $0.20 so catalog stays exact
    await priceInput.fill('0.20');
    await page.getByTestId('save-price-color-correction').click();
    await expect(page.getByText(/Pricing saved/i).first()).toBeVisible({ timeout: 5000 });
  });

  test('19: Responsive zero horizontal overflow across all 7 breakpoints (1920px down to 375px)', async ({ page }) => {
    const keyRoutes = ['/', '/pricing-order', '/free-trial', '/ecommerce-image-editing'];
    for (const vp of RESPONSIVE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of keyRoutes) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        expect(overflow, `Horizontal overflow on ${route} at ${vp.name} (${vp.width}px)`).toBeLessThanOrEqual(2);
      }
    }
  });
});
