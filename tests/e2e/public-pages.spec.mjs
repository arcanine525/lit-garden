import { expect, test } from '@playwright/test';

const viewports = [
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 }
];

const publicRoutes = [
  {
    path: '/about',
    title: 'Giới thiệu · Vườn Văn',
    heading: 'Vườn Văn — Không gian dạy và học viết',
    navLabel: 'Giới thiệu'
  },
  {
    path: '/privacy',
    title: 'Chính sách quyền riêng tư · Vườn Văn',
    heading: 'Chính sách quyền riêng tư',
    navLabel: 'Quyền riêng tư'
  },
  {
    path: '/terms',
    title: 'Điều khoản sử dụng · Vườn Văn',
    heading: 'Điều khoản sử dụng',
    navLabel: 'Điều khoản'
  }
];

test('Public OAuth branding pages are reachable without login while / stays redirected to /auth/login', async ({ page, request }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(page.getByRole('heading', { name: 'Vào khu vườn của mình' })).toBeVisible();
  await expect(page.getByText(/trải nghiệm|demo/i)).toHaveCount(0);

  const authNav = page.getByRole('navigation', { name: 'Thông tin về Vườn Văn' });
  await expect(authNav.getByRole('link', { name: 'Giới thiệu' })).toHaveAttribute('href', '/about');
  await expect(authNav.getByRole('link', { name: 'Quyền riêng tư' })).toHaveAttribute('href', '/privacy');
  await expect(authNav.getByRole('link', { name: 'Điều khoản' })).toHaveAttribute('href', '/terms');

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeInViewport();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `login overflow at ${viewport.width}`).toBeLessThanOrEqual(0);
  }

  await authNav.getByRole('link', { name: 'Giới thiệu' }).click();
  await expect(page).toHaveURL(/\/about$/);

  for (const route of publicRoutes) {
    const response = await request.get(route.path, { maxRedirects: 0 });
    expect(response.status(), route.path).toBe(200);

    await page.goto(route.path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    await expect(page).toHaveTitle(route.title);
    await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Đến nội dung chính' })).toHaveAttribute('href', '#public-main');
    await expect(page.getByRole('navigation', { name: 'Điều hướng công khai' })
      .getByRole('link', { name: route.navLabel })).toHaveAttribute('aria-current', 'page');

    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await expect.poll(() => page.evaluate(() =>
        Array.from(document.images).every(img => img.complete && img.naturalWidth > 0)
      ), { message: `Images should load on ${route.path} at ${viewport.width}px` }).toBe(true);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${route.path} overflow at ${viewport.width}`).toBeLessThanOrEqual(0);
    }
  }

  await page.goto('/about');
  await expect(page.getByRole('heading', { name: 'Lợi ích cho giáo viên và học sinh' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cách cấp tài khoản' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Vì sao giáo viên kết nối Google Drive?' })).toBeVisible();
  await expect(page.locator('main a[href="/privacy"]')).toBeVisible();
  await expect(page.locator('main a[href="/terms"]')).toBeVisible();
  await expect(page.locator('main a[href="/auth/login"]')).toBeVisible();

  await page.goto('/privacy');
  await expect(page.getByText('openid', { exact: true })).toBeVisible();
  await expect(page.getByText('https://www.googleapis.com/auth/drive.file', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Phạm vi Google OAuth/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Dữ liệu trên Drive, cơ sở dữ liệu và trình duyệt/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Quyền xem theo vai trò/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Thu hồi kết nối và hỗ trợ, xóa/ })).toBeVisible();

  await page.goto('/terms');
  await expect(page.getByRole('heading', { name: /Phạm vi sử dụng/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Trách nhiệm tài khoản/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Nội dung và chia sẻ trong lớp/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Hỗ trợ/ })).toBeVisible();

  await page.getByRole('banner').getByRole('link', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(page.getByRole('heading', { name: 'Vào khu vườn của mình' })).toBeVisible();
});
