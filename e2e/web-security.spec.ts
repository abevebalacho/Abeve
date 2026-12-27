import { expect, test, type Page } from '@playwright/test';

// The Content-Security-Policy of the website, in a real browser. A page that breaks its own policy looks
// fine and does nothing, so every page is opened here. The pages after sign-in are in e2e/stack.

const PAGES = [
  '/',
  '/privacy',
  '/terms',
  '/delete-account',
  '/sign-in',
  '/two-step',
  '/dashboard',
  '/dashboard/users',
  '/dashboard/users/aaaaaaaa-0000-4000-8000-000000000001',
  '/dashboard/switches',
  '/dashboard/log',
  '/dashboard/jobs',
  '/project',
  '/project/stages',
  '/project/tasks',
  '/project/control',
  '/learn',
  '/learn/11',
  '/learn/glossary',
  '/learn/map',
  '/learn/practice',
  '/no-such-page',
];

/** What the policy blocked, from the moment the page opens. */
async function watchBlocked(page: Page) {
  await page.addInitScript(() => {
    const blocked: string[] = [];
    Object.assign(window, { blocked });
    document.addEventListener('securitypolicyviolation', (event) => {
      blocked.push(`${event.effectiveDirective}: ${event.blockedURI}`);
    });
  });
  return () => page.evaluate(() => (window as unknown as { blocked: string[] }).blocked);
}

/** React marks what it took over. Without its code the page is only a picture. */
const isAlive = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('body *')].some((element) =>
      Object.keys(element).some((key) => key.startsWith('__react')),
    ),
  );

test('every page works, and its policy blocks nothing that belongs to it', async ({ page }) => {
  const blocked = await watchBlocked(page);
  for (const path of PAGES) {
    await test.step(path, async () => {
      const answer = await page.goto(path);
      expect(answer?.headers()['content-security-policy']).toContain("'strict-dynamic'");
      await expect.poll(() => isAlive(page)).toBe(true);
      expect(await blocked()).toEqual([]);
    });
  }
});

test('the nonce changes on every visit, and a visitor cannot choose it', async ({ request }) => {
  const nonces = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const answer = await request.get('/', {
      headers: { 'content-security-policy': "script-src 'nonce-chosen'", 'x-nonce': 'chosen' },
    });
    const policy = answer.headers()['content-security-policy'] ?? '';
    const nonce = /'nonce-([^']+)'/.exec(policy)?.[1] ?? '';
    expect(nonce.length).toBeGreaterThan(20);
    const html = await answer.text();
    expect(html).not.toContain('chosen');
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    expect(scripts.length).toBeGreaterThan(3);
    expect(scripts.filter((script) => !script.includes(`nonce="${nonce}"`))).toEqual([]);
    nonces.add(nonce);
  }
  expect(nonces.size).toBe(3);
});

test('code that someone put into a page does not run', async ({ page }) => {
  const blocked = await watchBlocked(page);
  await page.route('/privacy', async (route) => {
    const answer = await route.fetch();
    const attack = `<script>window.attacked = 'script'</script>
      <img src="data:," onerror="window.attacked = 'attribute'">
      <script src="https://attacker.example/x.js"></script>`;
    const body = (await answer.text()).replace('</header>', `</header>${attack}`);
    await route.fulfill({ response: answer, body });
  });
  await page.goto('/privacy');
  await expect.poll(async () => (await blocked()).length).toBeGreaterThanOrEqual(3);
  expect(await page.evaluate(() => 'attacked' in window)).toBe(false);
});
