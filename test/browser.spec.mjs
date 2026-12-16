import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

// Intercept every request, including navigation. Never use a live zone or account.
const origin = 'https://worker.example';
const admin = randomUUID();
let mf;
test.beforeAll(() => {
  mf = new Miniflare(convertV4MiniflareOptions({
    modules:true, scriptPath:'dist/index.js', compatibilityDate:'2024-12-01',
    host:'127.0.0.1', cf:false, kvNamespaces:['BLOCKLIST'], bindings:{ADMIN_KEY:admin},
    durableObjects:{ RULE_STORE:{className:'RuleStore',useSQLite:true} },
    outboundService:() => new Response(null,{status:503}),
  }));
});
test.afterAll(async () => { await mf.dispose(); });
test.beforeEach(async ({page}) => {
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/dns-query') return route.fulfill({json:{Status:2}});
    const res = await mf.dispatchFetch(req.url(), {
      method:req.method(), headers:req.headers(), body:req.postDataBuffer() ?? undefined,
    });
    await route.fulfill({status:res.status, headers:Object.fromEntries(res.headers),
      body:Buffer.from(await res.arrayBuffer())});
  });
});

async function fit(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), page.url()).toBeLessThanOrEqual(1);
}

for (const [lang,width] of [['tr',360],['en',1440],['en',360],['tr',1440]]) {
  test('setup, error states, admin and public pages: ' + lang + ' ' + width, async ({page}, info) => {
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewportSize({width,height:900});
    await page.goto(origin+'/?lang='+lang);
    await expect(page.locator('#workerUrl')).toHaveText(origin+'/dns-query');
    await fit(page);
    await page.screenshot({path:info.outputPath('home.png'),fullPage:true});
    await page.locator('a.primary[href^="/setup"]').click();
    await page.locator('input[value="android"]').check();
    await page.locator('form button.primary').press('Enter');
    await expect(page.locator('#dohUrlDisplay')).toHaveText(origin+'/dns-query');
    await expect(page.locator('.qr svg')).toBeVisible();
    await fit(page);
    await page.locator('#testBtn').click();
    await expect(page.locator('#dnsStatus')).toContainText('SERVFAIL');
    await page.screenshot({path:info.outputPath('setup.png'),fullPage:true});
    for (const path of ['blocklist','transparency','whoami','admin/dashboard']) {
      await page.goto(origin+'/'+path+'?lang='+lang);
      await expect(page.locator('html')).toHaveAttribute('lang',lang);
      await fit(page);
    }
    await page.locator('#loginKeyInput').fill(admin);
    await page.locator('#loginBtn').click();
    await expect(page.locator('#dashboardMain')).toBeVisible();
    await fit(page);
    await page.locator('[data-tab="rules"]').click();
    await page.fill('#domain','ads.doubleclick.net');
    await page.locator('#inspect button').click();
    await expect(page.locator('#decision')).toContainText('doubleclick.net');
    await page.locator('#previewRule').click();
    await expect(page.locator('#preview')).toBeVisible();
    await fit(page);
    await page.locator('[data-tab="policy"]').click();
    await page.locator('#profile').selectOption('strict');
    await page.fill('#compareSamples','criteo.com');
    await page.locator('#compare').click();
    await expect(page.locator('#changes')).toContainText('criteo.com');
    await fit(page);
    await page.screenshot({path:info.outputPath('policy.png'),fullPage:true});
    await page.locator('#apply').click();
    await expect(page.locator('#activeProfile')).toContainText(lang==='tr' ? 'Sıkı' : 'Strict');
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#undo').click();
    await expect(page.locator('#activeProfile')).toContainText(lang==='tr' ? 'Dengeli' : 'Balanced');
    await page.locator('#logout').click();
    await expect(page.locator('#dashboardMain')).toBeHidden();
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
    expect(errors).toEqual([]);
  });
}
