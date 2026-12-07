import { expect, test } from '@playwright/test';

test.describe('CAMPUS FIND Web Catalogue, Auth & Accessibility', () => {
  test('renders clean catalogue structure with accessible landmarks', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Catalogue filters' })).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Search lost or found items' })).toBeVisible();
  });

  test('enforces @rnsit.ac.in email domain and 6-character minimum password on registration', async ({
    page,
  }) => {
    await page.goto('/register');
    await expect(
      page.getByRole('heading', { name: /Create your CAMPUS FIND account/i })
    ).toBeVisible();

    await page.getByLabel(/Full name/i).fill('Test Student');
    await page.getByLabel(/College email/i).fill('student@college.edu');
    await page.getByLabel(/Department/i).fill('Computer Science');
    await page.getByLabel(/^Password/i).fill('12345');
    await page.getByLabel(/Confirm password/i).fill('12345');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /Register & Send Verification Code/i }).click();

    await expect(page).toHaveURL(/\/register/);
    await expect(page.getByText(/@rnsit\.ac\.in/i).first()).toBeVisible();
    await expect(page.getByText(/at least 6 characters/i).first()).toBeVisible();
  });

  test('toggles password visibility via eye icon without submitting or losing value on login, register, and reset-password', async ({
    page,
  }) => {
    // 1. Login page
    await page.goto('/login');
    const loginPw = page.getByLabel(/^Password/i);
    await loginPw.fill('abc123');
    await expect(loginPw).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(loginPw).toHaveAttribute('type', 'text');
    await expect(loginPw).toHaveValue('abc123');
    await expect(page).toHaveURL(/\/login/);

    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(loginPw).toHaveAttribute('type', 'password');
    await expect(loginPw).toHaveValue('abc123');

    // 2. Register page (both password and confirm password)
    await page.goto('/register');
    const regPw = page.getByLabel(/^Password/i);
    const regConfirm = page.getByLabel(/Confirm password/i);
    await regPw.fill('CampusPass2026');
    await regConfirm.fill('CampusPass2026');

    const showButtons = page.getByRole('button', { name: 'Show password' });
    await expect(showButtons).toHaveCount(2);
    await showButtons.nth(0).click();
    await expect(regPw).toHaveAttribute('type', 'text');
    await expect(regPw).toHaveValue('CampusPass2026');
    await expect(regConfirm).toHaveAttribute('type', 'password');

    // 3. Reset password page
    await page.goto('/reset-password');
    const resetPw = page.getByLabel(/^New password/i);
    await resetPw.fill('NewPass6');
    await page.getByRole('button', { name: 'Show password' }).first().click();
    await expect(resetPw).toHaveAttribute('type', 'text');
    await expect(resetPw).toHaveValue('NewPass6');
  });
});
