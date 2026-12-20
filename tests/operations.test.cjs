const assert = require('node:assert/strict');
const { scenario } = require('./browser.cjs');

async function raiseAlarm(app, desk) {
  await app.click('[data-fold="smart"]');
  await app.click('#shJump');
  await app.click('[data-sh-alarm="smoke:sm1"]');
  await desk.click('[data-section="faults"]');
  await desk.waitForSelector('[data-sh-fault="sm1"]');
}

async function access(app, level) {
  await app.click('.nav-btn[data-tab="me"]');
  await app.click('#meAccess');
  if (level === 'none') app.once('dialog', d => d.accept());
  await app.click('[data-ac-level="' + level + '"]');
}

scenario('revoking sharing immediately removes a live alarm, including its dispatch action', async ({app, consolePage: desk}) => {
  await raiseAlarm(app, desk);
  await access(app, 'none');
  await desk.waitForSelector('[data-sh-fault="sm1"]', { state: 'detached' });
  await desk.reload();
  assert.equal(await desk.locator('[data-sh-fault]').count(), 0);
});

scenario('dispatched alarm survives a reload and the next ticket gets a distinct ID', async ({app, consolePage: desk}) => {
  await raiseAlarm(app, desk);
  await desk.click('[data-sh-fault="sm1"]');
  const id = await desk.evaluate(() => JSON.parse(localStorage.getItem('nuanshu-smarthome-v1')).smoke[0].order);
  assert.ok(id);
  await desk.reload();
  const row = desk.locator('.order-row[data-id="' + id + '"]');
  assert.equal(await row.count(), 1);
  await desk.click('[data-section="faults"]');
  assert.ok(await desk.locator('[data-sh-fault="sm1"]').isDisabled());
  await desk.click('[data-fault="f2"]');
  assert.equal(await row.count(), 1);
  await desk.reload();
  assert.ok(await desk.locator('[data-fault="f2"]').isDisabled());
});

scenario('remote reset survives reload and closes only the linked repair, not a device inspection', async ({app, consolePage: desk}) => {
  await access(app, 'full');
  await app.click('#acBack');
  await desk.click('[data-section="monitor"]');
  await desk.click('.device-row[data-id="d3"]');
  await desk.click('[data-act="ticket"]');
  await desk.click('[data-section="overview"]');
  await desk.click('[data-overview="projects"]');
  await desk.click('.project-row[data-id="p1"]');
  await desk.click('[data-ac-act="h-xh|f1"]');
  await app.waitForFunction(() => document.querySelector('.rp-score')?.innerText.includes('91'));
  assert.match(await desk.locator('.order-row').filter({hasText:'主动运维'}).innerText(), /待接单/);
  await desk.reload();
  await app.reload();
  assert.equal(await desk.locator('[data-fault="f1"]').count(), 0);
  assert.match(await desk.locator('.order-row[data-id="WO-2233"]').innerText(), /已完成/);
  assert.match(await app.locator('.rp-score').innerText(), /91/);
  assert.match(await desk.locator('.device-row[data-id="d3"]').innerText(), /28.0℃/);
});

scenario('a completed ordinary ticket stays completed across tabs and reload', async ({consolePage: desk, open}) => {
  const other = await open('console');
  await desk.click('[data-section="orders"]');
  await desk.click('.order-row[data-id="WO-2231"]');
  await desk.click('#orderAdvance');
  await desk.reload();
  for (const page of [desk, other]) {
    assert.match(await page.locator('.order-row[data-id="WO-2231"]').innerText(), /已完成/);
  }
});

scenario('zero energy is a flat line and an unknown comparison is not reported as savings', async ({consolePage: desk}) => {
  await desk.evaluate(() => { window.__NS_ENERGY = Array(24).fill(0); window.__NS_rerender(); });
  const points = await desk.locator('#energyChart polyline').getAttribute('points');
  assert.doesNotMatch(points, /NaN|Infinity/);
  assert.equal(new Set(points.split(' ').map(pair => pair.split(',')[1])).size, 1);
  assert.doesNotMatch(await desk.locator('body').innerText(), /较昨日 −6.2%/);
});

scenario('revocation clears private telemetry and faults without hiding other projects', async ({app, consolePage: desk}) => {
  await desk.click('[data-section="monitor"]');
  await desk.click('.device-row[data-id="d3"]');
  await desk.waitForSelector('#telemetryChart');
  await access(app, 'none');
  await desk.waitForSelector('#telemetryChart', { state:'detached' });
  assert.equal(await desk.locator('.device-row[data-id="x7"],[data-fault="f1"],[data-fault="f6"]').count(), 0);
  assert.equal(await desk.locator('[data-fault="f2"]').count(), 1);
  await app.click('[data-ac-level="monitor"]');
  await desk.waitForSelector('.device-row[data-id="d3"]');
  assert.equal(await desk.locator('[data-fault="f1"]').count(), 1);
});

scenario('a failed storage write does not mark the device as repaired', async ({app, consolePage: desk}) => {
  await access(app, 'full');
  await desk.click('[data-overview="projects"]');
  await desk.click('.project-row[data-id="p1"]');
  await desk.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'nuanshu-operations-v1') throw new DOMException('Quota', 'QuotaExceededError');
      return write.call(this, key, value);
    };
  });
  await desk.click('[data-ac-act="h-xh|f1"]');
  assert.equal(await desk.locator('[data-fault="f1"]').count(), 1);
  assert.match(await desk.locator('.device-row[data-id="d3"]').textContent(), /31\.2℃/);
  assert.match(await desk.locator('.order-row[data-id="WO-2233"]').textContent(), /待接单/);
});

scenario('old completed repairs and alarm IDs migrate without relying on future log contents', async ({app, consolePage: desk}) => {
  await raiseAlarm(app, desk);
  await access(app, 'full');
  await app.evaluate(() => {
    const homes = JSON.parse(localStorage.getItem('nuanshu-homes-v1'));
    homes.homes[0].access.log = [{t:'2026-10-01', text:'远程完成：下调地暖供水温度设定并复位告警', by:'运营中心'}];
    localStorage.setItem('nuanshu-homes-v1', JSON.stringify(homes));
    const smart = JSON.parse(localStorage.getItem('nuanshu-smarthome-v1'));
    smart.smoke[0].order = 'WO-2300';
    localStorage.setItem('nuanshu-smarthome-v1', JSON.stringify(smart));
  });
  await desk.reload();
  assert.equal(await desk.locator('.order-row[data-id="WO-2300"]').count(), 1);
  assert.match(await desk.locator('.order-row[data-id="WO-2233"]').textContent(), /已完成/);
  await app.evaluate(() => {
    const homes = JSON.parse(localStorage.getItem('nuanshu-homes-v1'));
    homes.homes[0].access.log = [];
    localStorage.setItem('nuanshu-homes-v1', JSON.stringify(homes));
  });
  await desk.reload();
  assert.equal(await desk.locator('[data-fault="f1"]').count(), 0);
});

scenario('energy source is explicit and invalid readings fall back to demo data', async ({consolePage: desk}) => {
  await desk.addInitScript(() => { window.NS_API_BASE = location.origin; });
  let data = Array(24).fill(0);
  await desk.route('**/api/energy24h', route => route.fulfill({ json:{ values:data } }));
  await desk.reload();
  await desk.waitForFunction(() => window.__NS_STATUS.ok);
  assert.doesNotMatch(await desk.locator('#nsBridgeBadge').textContent(), /undefined 小时|来自 undefined/);
  assert.match(await desk.locator('#energySource').textContent(), /接口/);
  data = Array(24).fill(null);
  await desk.reload();
  await desk.waitForLoadState('networkidle');
  assert.match(await desk.locator('#energySource').textContent(), /演示/);
  assert.equal(await desk.evaluate(() => window.__NS_STATUS.ok), false);
});

scenario('monitoring opens the owner consent flow and a revoked button cannot process a fault', async ({app, consolePage: desk}) => {
  await desk.click('[data-section="monitor"]');
  await desk.click('.device-row[data-id="d3"]');
  await desk.click('[data-act="dispatch"]');
  await desk.click('[data-ac-request="h-xh"]');
  await app.click('[data-ac-open="h-xh"]');
  await app.click('#acApprove');
  const action = desk.locator('[data-ac-act="h-xh|f1"]');
  const previous = await action.elementHandle();
  await app.click('#acEnd');
  await action.waitFor({ state:'detached' });
  await previous.evaluate(button => button.click());
  assert.equal(await desk.locator('[data-fault="f1"]').count(), 1);
  assert.match(await desk.locator('.order-row[data-id="WO-2233"]').textContent(), /待接单/);
});
