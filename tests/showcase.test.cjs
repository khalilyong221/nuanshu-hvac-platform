const assert = require('node:assert/strict');
const { scenario } = require('./browser.cjs');

scenario('展示页切换房间并控制真实演示状态，业主与面板同步', async ({open,app,panel}) => {
  const home = await open('showcase');
  await home.click('[data-room="master"]');
  assert.equal(await home.locator('#roomLabel').textContent(), '主卧');
  await home.click('#increase');
  await panel.click('[data-floor="2楼"]');
  await panel.click('[data-room="master"]');
  await panel.locator('.hp-settemp .v').filter({ hasText: '25.6' }).waitFor();
  await panel.click('#hpTempDown');
  await home.locator('#target').filter({ hasText:'25.1' }).waitFor();
  await home.click('[data-room="living"]');
  await app.click('#tempUp');
  await home.locator('#target').filter({ hasText:'26.0' }).waitFor();
  await app.locator('[data-fold="rooms"]').click();
  await app.locator('[data-swkey="living"][aria-checked="true"]').waitFor();
  await home.click('#power');
  await app.locator('.home-hero .state', {hasText:'已关闭'}).waitFor();
  await app.locator('[data-swkey="living"][aria-checked="false"]').waitFor();
});

scenario('手机导航、主题、终端入口及全套预览图都可用', async ({open}) => {
  const home = await open('showcase');
  await home.setViewportSize({ width:390, height:844 });
  await home.emulateMedia({ reducedMotion:'reduce' });
  await home.click('#appearance');
  await home.click('[data-theme-btn="dark"]');
  assert.equal(await home.getAttribute('html','data-theme'), 'dark');
  await home.click('#menu');
  await home.click('nav [href="#products"]');
  assert.equal(await home.locator('#nav').isVisible(), false);
  assert.deepEqual(await home.locator('.product').evaluateAll(items => items.map(a => a.getAttribute('href'))),
    ['app.html','panel.html','console.html']);
  await home.click('details[data-gallery="service"] summary');
  await home.click('#zoom');
  const gallery = new Set();
  for (let i = 0; i < 14; i++) {
    await home.locator('#large').evaluate(img => img.decode());
    gallery.add(await home.getAttribute('#large', 'src'));
    await home.keyboard.press('ArrowRight');
  }
  assert.equal(gallery.size, 14);
  await home.keyboard.press('Escape');
  assert.equal(await home.locator('#gallery').isVisible(), false);
  for (const page of [home, await open('pipeline')]) {
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:800});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, page.url());
    }
  }
});
