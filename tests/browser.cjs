const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const origin = 'https://nuanshu.test';
let browser;

before(async () => {
  const options = { headless: true };
  if (process.env.CHROME_PATH) options.executablePath = process.env.CHROME_PATH;
  else if (process.platform === 'win32' && !existsSync(chromium.executablePath())) options.channel = 'chrome';
  browser = await chromium.launch(options);
});
after(async () => { await browser?.close(); });

// Use an isolated origin and an empty browser profile per test. No external HTTP.
function scenario(name, run) {
  test(name, async t => {
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    t.after(() => context.close());
    context.setDefaultTimeout(3000);
    const errors = [];
    context.on('weberror', error => errors.push(String(error.error())));
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (!/^\/(?:[\w-]+\.(?:html|js|css)|(?:fonts|images)\/[\w.-]+)$/.test(url.pathname))
        return route.fulfill({ status: 404, body: '' });
      const file = path.join(root, url.pathname);
      if (!existsSync(file)) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ path: file });
    });
    async function open(file) {
      const page = await context.newPage();
      await page.goto(origin + '/' + file + '.html');
      return page;
    }
    const app = await open('app');
    await app.locator('#lgDemo').click();
    const panel = await open('panel');
    const consolePage = await open('console');
    await run({ app, panel, consolePage, open });
    assert.deepEqual(errors, [], 'Unexpected page errors');
  });
}

module.exports = { scenario };
