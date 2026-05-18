import { chromium, type FullConfig } from '@playwright/test';
import fs from 'fs';
import path from 'path';

async function globalSetup(config: FullConfig) {
  const email = process.env.E2E_ADMIN_EMAIL || process.env.TEST_ADMIN_EMAIL || 'ekadwrama@gmail.com';
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://qdtfecuzatcbggypllhr.supabase.co';
  const baseURL = config.projects[0].use.baseURL || 'http://localhost:3000';

  console.log(`[globalSetup] Generating mock session for test user: ${email}...`);

  // Create authentication directory if it does not exist
  const authDir = path.join(process.cwd(), 'playwright/.auth');
  if (!fs.existsSync(authDir)) {
    fs.mkdirSync(authDir, { recursive: true });
  }

  // 1. Construct mock session representing the admin user
  const mockSession = {
    access_token: 'mock-e2e-token-12345',
    refresh_token: 'mock-e2e-refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: 'e2e-admin-uuid-12345',
      email: email,
      role: 'authenticated',
      aud: 'authenticated',
    }
  };

  // 2. Construct cookie value base64-encoded
  const projectRef = new URL(supabaseUrl).hostname.split('.')[0];
  const cookieName = `sb-${projectRef}-auth-token`;
  const sessionString = JSON.stringify(mockSession);
  const cookieValue = `base64-${Buffer.from(sessionString).toString('base64')}`;

  // 3. Write storage state directly to playwright/.auth/admin.json to guarantee reliable E2E loading
  const storageState = {
    cookies: [
      {
        name: cookieName,
        value: cookieValue,
        domain: 'localhost',
        path: '/',
        expires: Math.floor(Date.now() / 1000) + 3600,
        httpOnly: true,
        secure: false,
        sameSite: 'Lax'
      },
      {
        name: cookieName,
        value: cookieValue,
        domain: '127.0.0.1',
        path: '/',
        expires: Math.floor(Date.now() / 1000) + 3600,
        httpOnly: true,
        secure: false,
        sameSite: 'Lax'
      },
      {
        name: 'arkadex-e2e-auth',
        value: 'true',
        domain: 'localhost',
        path: '/',
        expires: Math.floor(Date.now() / 1000) + 3600,
        httpOnly: false,
        secure: false,
        sameSite: 'Lax'
      },
      {
        name: 'arkadex-e2e-auth',
        value: 'true',
        domain: '127.0.0.1',
        path: '/',
        expires: Math.floor(Date.now() / 1000) + 3600,
        httpOnly: false,
        secure: false,
        sameSite: 'Lax'
      }
    ],
    origins: []
  };

  const statePath = path.join(authDir, 'admin.json');
  fs.writeFileSync(statePath, JSON.stringify(storageState, null, 2));
  console.log(`[globalSetup] Storage state successfully saved to ${statePath}`);

  // 4. Verify the state works using a fresh context
  const browser = await chromium.launch();
  const context = await browser.newContext({ storageState: statePath });

  try {
    const page = await context.newPage();
    console.log(`[globalSetup] Navigating to ${baseURL}/admin/bulk-upload to verify mock auth...`);
    await page.goto(`${baseURL}/admin/bulk-upload`);
    
    await page.waitForTimeout(2000);
    const currentUrl = page.url();
    
    if (currentUrl.endsWith('/') && !currentUrl.includes('/admin')) {
      const bodyText = await page.innerText('body');
      throw new Error(
        `[globalSetup] Auth verification failed! Redirected to homepage. ` +
        `Current URL: ${currentUrl}. Page body snippet: ${bodyText.substring(0, 200)}`
      );
    }

    console.log(`[globalSetup] Verification passed! URL: ${currentUrl}`);
  } catch (err: unknown) {
    if (err instanceof Error) {
      console.error(`[globalSetup] Error occurred during globalSetup verification:`, err.message);
    } else {
      console.error(`[globalSetup] Error occurred during globalSetup verification:`, err);
    }
    throw err;
  } finally {
    await browser.close();
  }
}

export default globalSetup;
