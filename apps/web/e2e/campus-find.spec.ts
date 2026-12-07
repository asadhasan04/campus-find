import { expect, test } from '@playwright/test';

test.describe('CAMPUS FIND Web Catalogue & Accessibility', () => {
  test('renders clean catalogue structure with accessible landmarks', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Catalogue filters' })).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Search lost or found items' })).toBeVisible();
  });

  test('enforces registration policy & validation rules', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByRole('heading', { name: /Create your CAMPUS FIND account/i })).toBeVisible();
    await page.getByLabel(/College email/i).fill('student@gmail.com');
    await page.getByRole('button', { name: /Register/i }).click();
    await expect(page).toHaveURL(/\/register/);
  });

  test('navigates cleanly to sign in and forgot password', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Sign in to CAMPUS FIND/i })).toBeVisible();
    await page.getByRole('link', { name: /Forgot password/i }).click();
    await expect(page).toHaveURL(/\/forgot-password/);
  });
});
