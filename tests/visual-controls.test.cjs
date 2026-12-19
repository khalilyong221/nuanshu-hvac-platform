const assert = require('node:assert/strict');
const { scenario } = require('./browser.cjs');

// Verify the final CSS after the theme, active state and viewport rules have applied.
async function photos(locator) {
  return locator.evaluateAll(elements => Promise.all(elements.map(async el => {
    const image = getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/);
    if (!image) return null;
    const img = new Image();
    img.src = image[1];
    await img.decode();
    return new URL(img.src).pathname.split('/').pop();
  })));
}

scenario('管家首页电源只切换客厅并同步到面板，儿童房与客厅图片独立', async ({app,panel}) => {
  const rooms = () => app.evaluate(() => JSON.parse(localStorage.getItem('nuanshu-rooms-v1')).rooms);
  const before = await rooms();
  await panel.click('.hp-roomcard[data-room="living"]');
  await app.setViewportSize({width:320,height:720});
  await app.click('#homePower');
  await panel.locator('#hpRoomPwr[aria-pressed="false"]').waitFor();
  assert.equal(await app.textContent('#homePower'), '开机');
  assert.deepEqual(await rooms(), {...before, living:{...before.living,on:false}});
  await app.reload();
  await app.locator('#homePower[aria-pressed="false"]').click();
  await panel.locator('#hpRoomPwr[aria-pressed="true"]').waitFor();
  assert.deepEqual(await rooms(), before);
  await app.setViewportSize({width:1440,height:900});
  for (const key of ['living','master','study','kids']) {
    await app.click('[data-room-link="'+key+'"]');
    assert.deepEqual(await photos(app.locator('.interior,.rd-stats')), Array(2).fill('room-'+key+'.webp'));
  }
});

scenario('面板和管家四路摄像头图像一致，隐私模式不显示预览', async ({app,panel}) => {
  await panel.click('.hp-navbtn[data-tab="smart"]');
  if (await app.locator('#shJump').isHidden()) await app.click('[data-fold="smart"]');
  await app.click('#shJump');
  const feeds = panel.locator('.hs-cam');
  const previews = app.locator('.sh-camview');
  const on = ['cam-entry.webp','cam-living.webp','cam-garage.webp','cam-garden.webp'];
  const privacy = [...on.slice(0,3), null];
  assert.deepEqual(await photos(feeds), privacy);
  await panel.click('[data-hs-cam="cam4"]');
  await app.locator('[data-camera="cam4"]:not(.off)').waitFor();
  assert.deepEqual(await photos(feeds), on);
  assert.deepEqual(await photos(previews), on);
  await app.click('[data-sh-cam="cam4"]');
  await panel.locator('[data-hs-cam="cam4"].off').waitFor();
  assert.deepEqual(await photos(feeds), privacy);
  assert.deepEqual(await photos(previews), privacy);
});

scenario('六个场景都显示独立背景，执行后仍保留配图且同步启用状态', async ({app,panel}) => {
  await panel.click('.hp-navbtn[data-tab="scenes"]');
  const cards = panel.locator('.hp-scenecard');
  const names = await photos(cards);
  assert.equal(names.length, 6);
  assert.ok(names.every(Boolean));
  assert.equal(new Set(names).size, 6);
  for (const mode of ['away','sleep','eco','movie','cook','home']) {
    await panel.click('.hp-runbtn[data-scene="'+mode+'"]');
    await app.locator('.scene-btn[data-scene="'+mode+'"][aria-pressed="true"]').waitFor();
    assert.equal(await panel.locator('.hp-runbtn[aria-pressed="true"]').getAttribute('data-scene'), mode);
    assert.deepEqual(await photos(cards), names);
  }
  for (const width of [320,390,768,1440]) {
    await panel.setViewportSize({width,height:900});
    const overflow = await panel.locator('#hpContent').evaluate(el => [el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]);
    assert.equal(overflow[0], 0);
    if (width >= 768) assert.equal(overflow[1], 0);
  }
});

scenario('深浅主题均使用明亮的地图底色，故障标注跟随筛选', async ({consolePage: page}) => {
  for (const theme of ['light','dark']) {
    await page.click('[data-theme-btn="'+theme+'"]');
    const rgb = await page.locator('#mapStage').evaluate(el => getComputedStyle(el).backgroundColor);
    assert.ok(rgb.startsWith('rgb(') && rgb.match(/\d+/g).every(n => Number(n) > 180), rgb);
    await page.click('[data-mfilter="critical"]');
    const active = page.locator('#projectMap .pin:not(.dim)');
    assert.ok(await active.count() > 0);
    assert.equal(await active.count(), await page.locator('#projectMap .pin-callout.critical').count());
    await page.click('[data-mfilter="all"]');
    assert.equal(await active.count(), await page.locator('#projectMap .pin').count());
  }
});
