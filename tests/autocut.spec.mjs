import path from 'path';
import sharp from 'sharp';
import { test, expect } from '@playwright/test';

const CAR_SAMPLE = path.resolve(process.cwd(), 'public/images/autocut/car-before.jpg');
const BIKE_SAMPLE = path.resolve(process.cwd(), 'public/images/autocut/bike-before.jpg');
const CUSTOM_BG_SAMPLE = path.resolve(process.cwd(), 'public/backgrounds/concrete-gallery.webp');

const RUN_ID = Date.now();
const TEST_EMAIL = `autocut_e2e_${RUN_ID}@example.com`;
const TEST_PASS = 'AutoCut#Test2026';
const NEW_PASS = 'AutoCut#NewPass2026';

test.describe.serial('AutoCut Studio — Complete Production E2E Suite', () => {
  let firstProjectId = '';

  test('1. Landing page branding, health check, and zero Digi5 references', async ({ page, request }) => {
    const healthRes = await request.get('/api/health');
    expect(healthRes.status()).toBe(200);
    const health = await healthRes.json();
    expect(health.ok).toBe(true);
    expect(health.brand).toBe('TSW Auto AI');
    expect(health.dbState).toBe('connected');
    expect(health.storage.configured).toBe(true);
    expect(health.ai.engine).toMatch(/^local-onnx-/);
    expect(health.ai.license).toBeTruthy();

    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: /Transform Your Vehicle Photos with AI/i })
    ).toBeVisible();
    await expect(page.locator('body')).toContainText('TSW Auto AI');
    await expect(page.locator('body')).toContainText('$0.29');
    const bodyText = await page.locator('body').innerText();
    expect(bodyText.toLowerCase()).not.toContain('digi5');

    // Verify all showcase images on homepage load with naturalWidth > 0 (zero broken images)
    const brokenImgs = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img'));
      return imgs.filter((img) => img.complete && img.naturalWidth === 0).map((i) => i.src);
    });
    expect(brokenImgs).toEqual([]);
  });

  test('2. Signup, Logout, and Login flow', async ({ page }) => {
    await page.goto('/signup');
    await page.fill('#signupName', 'Alex Driver');
    await page.fill('#signupEmail', TEST_EMAIL);
    await page.fill('#signupCompany', 'Apex Motors');
    await page.fill('#signupPassword', TEST_PASS);
    await page.click('button[type="submit"]');

    await page.waitForURL('**/dashboard', { timeout: 20000 });
    await expect(page.getByTestId('free-remaining')).toContainText('2 / 2 Free Left');

    // Logout
    await page.getByRole('button', { name: /Logout/i }).click();
    await page.waitForURL('**/', { timeout: 15000 });

    // Login back in
    await page.goto('/login');
    await page.fill('#loginEmail', TEST_EMAIL);
    await page.fill('#loginPassword', TEST_PASS);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard', { timeout: 20000 });
    await expect(page.getByTestId('free-remaining')).toContainText('2 / 2 Free Left');
  });

  test('3. Upload Car -> Real Local AI BG Removal -> Transparent PNG -> Backgrounds -> Before/After -> 500KB Limit', async ({
    page,
  }) => {
    test.setTimeout(180000);
    // Sign in
    await page.goto('/login');
    await page.fill('#loginEmail', TEST_EMAIL);
    await page.fill('#loginPassword', TEST_PASS);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard', { timeout: 20000 });

    // Upload Car image directly from Dashboard
    await page.setInputFiles('[data-testid="dashboard-file-input"]', CAR_SAMPLE);
    await page.waitForURL('**/editor/*', { timeout: 95000 });

    firstProjectId = page.url().split('/editor/')[1].split('?')[0];
    expect(firstProjectId).toMatch(/^[0-9a-fA-F]{24}$/);

    // Verify cutout PNG loaded & verify genuine alpha transparency on the actual PNG bytes
    const cutoutImg = page.getByTestId('editor-cutout-img');
    await expect(cutoutImg).toBeVisible({ timeout: 20000 });
    const cutoutSrc = await cutoutImg.getAttribute('src');
    expect(cutoutSrc).toBeTruthy();

    const cutoutRes = await page.request.get(cutoutSrc);
    expect(cutoutRes.status()).toBe(200);
    const cutoutBuf = Buffer.from(await cutoutRes.body());
    const meta = await sharp(cutoutBuf).metadata();
    expect(meta.format).toBe('png');
    expect(meta.hasAlpha).toBe(true);

    const { data: rawRgba } = await sharp(cutoutBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let transparentPx = 0;
    let opaquePx = 0;
    const totalPx = rawRgba.length / 4;
    for (let i = 0; i < totalPx; i++) {
      const a = rawRgba[i * 4 + 3];
      if (a < 25) transparentPx++;
      if (a > 230) opaquePx++;
    }
    expect(transparentPx / totalPx).toBeGreaterThan(0.15);
    expect(opaquePx / totalPx).toBeGreaterThan(0.08);

    // Free remaining should now be 1 / 2
    await expect(page.getByTestId('editor-free-remaining')).toContainText('1 / 2');

    // Select built-in background
    await page.getByTestId('bg-preset-obsidian-showroom').click();
    await expect(page.getByTestId('editor-active-bg-label')).toContainText('Obsidian Showroom');
    await expect(page.getByTestId('editor-bg-layer')).toBeVisible();

    // Upload custom background
    await page.setInputFiles('[data-testid="editor-bg-input"]', CUSTOM_BG_SAMPLE);
    await expect(page.getByTestId('editor-active-bg-label')).toContainText('Custom Uploaded Background', {
      timeout: 20000,
    });

    // Switch back to built-in background repeatedly
    await page.getByTestId('bg-preset-white-cyclorama').click();
    await expect(page.getByTestId('editor-active-bg-label')).toContainText('Pure White Studio');

    // Test Layer 3 Manual Mask Correction modal (Restore / Remove / Zoom / Pan / Original Preview / Undo / Redo / Save)
    await page.getByTestId('editor-refine-mask-btn').click();
    await expect(page.getByTestId('mask-refine-modal')).toBeVisible();
    const maskCanvas = page.getByTestId('mask-refine-canvas');
    await expect(maskCanvas).toBeVisible({ timeout: 20000 });
    await page.getByTestId('mask-zoom-in').click();
    await expect(page.getByTestId('mask-zoom-label')).toContainText('125%');
    await page.getByTestId('mask-tool-pan').click();
    await page.getByTestId('mask-reset-view').click();
    await expect(page.getByTestId('mask-zoom-label')).toContainText('100%');
    await page.getByTestId('mask-preview-original').click();
    await page.getByTestId('mask-toggle-original').click();
    await page.getByTestId('mask-brush-erase').click();
    const box = await maskCanvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + 20, box.y + 20);
      await page.mouse.down();
      await page.mouse.move(box.x + 50, box.y + 40);
      await page.mouse.up();
    }
    await expect(page.getByTestId('mask-undo-btn')).toBeEnabled();
    await page.getByTestId('mask-undo-btn').click();
    await expect(page.getByTestId('mask-redo-btn')).toBeEnabled();
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/mask') && r.request().method() === 'POST' && r.status() === 200),
      page.getByTestId('mask-save-btn').click(),
    ]);
    await expect(page.getByTestId('mask-refine-modal')).toBeHidden();

    // Test Before/After slider toggle
    await page.getByTestId('editor-compare-toggle').click();
    await expect(page.getByTestId('editor-compare-slider')).toBeVisible();
    await page.getByTestId('editor-compare-toggle').click();

    // Test Zoom & Reset
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(page.getByTestId('editor-zoom-label')).toContainText('115%');
    await page.getByTestId('editor-reset-btn').click();
    await expect(page.getByTestId('editor-zoom-label')).toContainText('100%');

    // Verify Free Tier HD button is disabled & API enforces 500 KB restriction
    await expect(page.getByTestId('download-hd-btn')).toBeDisabled();
    const hdBlockedRes = await page.request.post(`/api/projects/${firstProjectId}/export`, {
      data: { quality: 'hd', format: 'jpeg', saveFinal: false },
    });
    expect(hdBlockedRes.status()).toBe(403);

    // Download 500 KB composite and verify <= 500 KB (512,000 bytes)
    const export500Res = await page.request.post(`/api/projects/${firstProjectId}/export`, {
      data: {
        backgroundType: 'preset',
        backgroundId: 'obsidian-showroom',
        transform: { x: 0, y: 0.04, scale: 0.9 },
        quality: '500kb',
        format: 'jpeg',
        saveFinal: true,
      },
    });
    expect(export500Res.status()).toBe(200);
    const exported500Buf = Buffer.from(await export500Res.body());
    expect(exported500Buf.length).toBeGreaterThan(5000);
    expect(exported500Buf.length).toBeLessThanOrEqual(500 * 1024);

    // Move project to Completed Projects
    await page.getByTestId('editor-complete-btn').click();
    await page.waitForTimeout(1000);
  });

  test('4. Upload Bike (2nd Free) + 3rd Vehicle ($0.29 Billable & HD Export Unlocked)', async ({ page }) => {
    test.setTimeout(210000);
    await page.goto('/login');
    await page.fill('#loginEmail', TEST_EMAIL);
    await page.fill('#loginPassword', TEST_PASS);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard', { timeout: 20000 });

    // Open Editor in Bike mode and upload Bike image (2nd free image)
    await page.goto('/editor?vehicle=bike');
    await page.setInputFiles('[data-testid="editor-vehicle-input"]', BIKE_SAMPLE);
    await page.waitForURL('**/editor/*', { timeout: 95000 });
    await expect(page.getByTestId('editor-cutout-img')).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId('editor-free-remaining')).toContainText('0 / 2');
    await expect(page.getByTestId('editor-total-processed')).toContainText('2');
    await expect(page.getByTestId('editor-billable-usd')).toContainText('$0.00');

    // Upload 3rd image (Car) -> should trigger $0.29 billable usage tracking & unlock HD download
    await page.goto('/editor?vehicle=car');
    await page.setInputFiles('[data-testid="editor-vehicle-input"]', CAR_SAMPLE);
    await page.waitForURL('**/editor/*', { timeout: 95000 });
    await expect(page.getByTestId('editor-cutout-img')).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId('editor-free-remaining')).toContainText('0 / 2');
    await expect(page.getByTestId('editor-total-processed')).toContainText('3');
    await expect(page.getByTestId('editor-billable-usd')).toContainText('$0.29');

    // HD Download button is now ENABLED on the 3rd (billable) image!
    await expect(page.getByTestId('download-hd-btn')).toBeEnabled();

    const thirdProjectId = page.url().split('/editor/')[1].split('?')[0];
    const hdRes = await page.request.post(`/api/projects/${thirdProjectId}/export`, {
      data: {
        backgroundType: 'preset',
        backgroundId: 'obsidian-showroom',
        transform: { x: 0, y: 0, scale: 0.9 },
        quality: 'hd',
        format: 'png',
        saveFinal: true,
      },
    });
    expect(hdRes.status()).toBe(200);
    const hdBuf = Buffer.from(await hdRes.body());
    const hdMeta = await sharp(hdBuf).metadata();
    expect(hdMeta.format).toBe('png');
    expect(hdMeta.width).toBeGreaterThanOrEqual(1000);
  });

  test('5. Working Projects & Completed Projects management + Profile Update + Contact + Admin', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.fill('#loginEmail', TEST_EMAIL);
    await page.fill('#loginPassword', TEST_PASS);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard', { timeout: 20000 });

    // Check My Projects (Working & Completed folders)
    await page.goto('/projects');
    await expect(page.getByTestId('folder-working-tab')).toBeVisible();
    await expect(page.getByTestId('folder-completed-tab')).toBeVisible();

    // Create a new named project, rename it, and delete it
    await page.getByTestId('new-project-btn').click();
    await page.fill('#newProjectName', 'Porsche 911 Test Project');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/projects') && r.request().method() === 'POST' && r.status() === 201),
      page.getByRole('button', { name: 'Create', exact: true }).click(),
    ]);
    await expect(page.locator('body')).toContainText('Porsche 911 Test Project');

    // Rename the created project (capture stable data-testid before <h3> turns into <input>)
    const createdCardTestId = await page
      .locator('[data-testid^="project-card-"]', { hasText: 'Porsche 911 Test Project' })
      .getAttribute('data-testid');
    const stableCard = page.getByTestId(createdCardTestId);
    await stableCard.getByTitle('Rename project').click();
    await stableCard.locator('input[type="text"]').fill('Porsche 911 GT3 RS');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/projects/') && r.request().method() === 'PATCH' && r.status() === 200),
      stableCard.getByRole('button', { name: 'Save name' }).click(),
    ]);
    await expect(page.locator('body')).toContainText('Porsche 911 GT3 RS');

    // Delete the renamed test project (with confirmation safeguard)
    await stableCard.getByTitle('Delete project').click();
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/projects/') && r.request().method() === 'DELETE' && r.status() === 200),
      stableCard.getByTestId('confirm-delete-project-btn').click(),
    ]);
    await expect(page.locator('body')).not.toContainText('Porsche 911 GT3 RS');

    // Check Completed Projects tab contains the completed car project
    await page.getByTestId('folder-completed-tab').click();
    await expect(page.getByTestId(`project-card-${firstProjectId}`)).toBeVisible();

    // Profile Update & Change Password
    await page.goto('/profile');
    await expect(page.locator('body')).toContainText('$0.29');
    await page.fill('#profileName', 'Alex Mercer Updated');
    await page.fill('#profileCompany', 'Mercer Motors');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/profile') && r.request().method() === 'PATCH' && r.status() === 200),
      page.getByRole('button', { name: /Save Profile/i }).click(),
    ]);
    await page.reload();
    await expect(page.locator('#profileName')).toHaveValue('Alex Mercer Updated');

    await page.fill('#curPass', TEST_PASS);
    await page.fill('#newPassInput', NEW_PASS);
    await page.fill('#confirmPassInput', NEW_PASS);
    await page.getByRole('button', { name: /Update Password/i }).click();
    await expect(page.locator('body')).toContainText('Password updated successfully');

    // Contact Us
    await page.goto('/contact');
    await page.fill('#contactName', 'Alex Mercer');
    await page.fill('#contactEmail', TEST_EMAIL);
    await page.fill('#contactMessage', 'Testing TSW Auto AI dealership inquiry.');
    await page.getByRole('button', { name: /Send Message/i }).click();
    await expect(page.locator('body')).toContainText('Thank you. Your message has been received', {
      timeout: 15000,
    });

    // Admin Access guard check
    await page.goto('/admin');
    await page.waitForURL('**/admin/login', { timeout: 15000 });
    await expect(page.getByRole('heading', { name: /TSW Auto AI Admin/i })).toBeVisible();
  });

  test('6. Responsive Mobile UI (390x844) — zero horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ['/', '/login', '/signup', '/contact']) {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      expect(overflow, `Horizontal overflow detected on ${route}`).toBe(false);
    }
  });
});
