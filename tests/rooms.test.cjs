const assert = require('node:assert/strict');
const { scenario } = require('./browser.cjs');

const snapshot = page => page.evaluate(() =>
  JSON.parse(localStorage.getItem('nuanshu-rooms-v1')).rooms
);
const readings = rooms => Object.values(rooms).map(r => [r.temp, r.humidity]);

scenario('首页切换模式后每次只调 0.5℃，温度、模式与开关双向同步', async ({ app, panel }) => {
  await panel.locator('.hp-roomcard[data-room="living"]').click();
  for (const mode of ['cool', 'dry', 'heat']) {
    await app.locator('[data-mode="' + mode + '"]').click();
  }
  await app.locator('#tempUp').click();
  assert.equal(await app.locator('#targetTempNum').textContent(), '26℃');
  await panel.locator('.hp-settemp .v', { hasText: '26.0℃' }).waitFor();
  await app.locator('[data-mode="cool"]').click();
  await panel.locator('[data-mode="cool"][aria-pressed="true"]').waitFor();
  await app.locator('[data-fold="rooms"]').click();
  await app.locator('[data-swkey="living"]').click();
  await panel.locator('#hpRoomPwr[aria-pressed="false"]').waitFor();
  await panel.locator('#hpRoomPwr').click();
  await app.locator('[data-swkey="living"][aria-checked="true"]').waitFor();
  await panel.locator('#hpTempDown').click();
  await app.locator('#targetTempNum', { hasText: '25.5℃' }).waitFor();
  assert.equal((await snapshot(app)).living.temp, 24.8);
});

scenario('两个端点的离家场景与面板首页预设覆盖八间房，实测值保持原样', async ({ app, panel }) => {
  const before = await snapshot(panel);
  assert.equal(Object.keys(before).length, 8);
  const checkAway = async () => {
    const rooms = await snapshot(app);
    assert.equal(Object.keys(rooms).length, 8);
    for (const [key, r] of Object.entries(rooms)) {
      assert.deepEqual([r.on, r.mode, r.target], [true, 'heat', 18], key);
    }
    assert.deepEqual(readings(rooms), readings(before));
  };
  await app.locator('.scene-btn[data-scene="away"]').click();
  await checkAway();
  await panel.locator('[data-season="夏季回家"]').click();
  await app.locator('[data-mode="cool"][aria-pressed="true"]').waitFor();
  await panel.locator('[data-season="离家"]').click();
  await checkAway();
  await panel.locator('[data-season="夏季回家"]').click();
  await panel.locator('[data-tab="scenes"]').click();
  await panel.locator('[data-scene="away"]').click();
  await checkAway();
  await panel.locator('[data-scene="eco"]').click();
  await app.locator('#targetTempNum', { hasText: '27℃' }).waitFor();
  assert.deepEqual(readings(await snapshot(app)), readings(before));
});

scenario('面板安防快捷卡只触发对应操作', async ({ panel, app }) => {
  const errors = [];
  panel.on('pageerror', err => errors.push(err.message));
  await panel.locator('[data-hsq="lock"]').click();
  await panel.locator('[data-hsq="lights"]').click();
  await panel.locator('[data-hsq="go"]').click();
  await panel.locator('#hsLock').waitFor();
  assert.deepEqual(errors, []);
  const smart = await app.evaluate(() => JSON.parse(localStorage.getItem('nuanshu-smarthome-v1')));
  assert.equal(smart.lock.locked, false);
  assert.equal(smart.lights.some(light => light.on), false);
});

scenario('面板房间快捷操作只改本房间，详情页更改目标值后保留风速', async ({ panel, app }) => {
  await panel.locator('.hp-roomcard[data-room="living"]').click();
  await panel.locator('[data-sc="light"]').click();
  await panel.locator('[data-sc="curtain"]').click();
  const smart = await app.evaluate(() => JSON.parse(localStorage.getItem('nuanshu-smarthome-v1')));
  assert.equal(smart.lights.filter(l => l.zone === '客厅').some(l => l.on), false);
  assert.equal(smart.lights.find(l => l.zone === '走廊').on, true);
  assert.equal(smart.curtains.find(c => c.zone === '客厅').open, false);
  await panel.locator('#hpFan').press('ArrowRight');
  await app.locator('[data-fold="rooms"]').click();
  await app.locator('.room-card[data-room="living"] .rn').click();
  await app.locator('#rdUp').click();
  await panel.locator('.hp-settemp .v', { hasText: '26.0℃' }).waitFor();
  assert.equal(await panel.locator('#hpFan').inputValue(), '4');
  await app.locator('#rdMode').selectOption('dry');
  await panel.locator('[data-mode="dry"][aria-pressed="true"]').waitFor();
  await app.locator('#rdPower').click();
  await panel.locator('#hpRoomPwr[aria-pressed="false"]').waitFor();
});

scenario('升级旧四房缓存保留已有读数，场景页执行离家和回家后可恢复默认控制', async ({ panel, app }) => {
  await app.evaluate(() => {
    const key = 'nuanshu-rooms-v1';
    const { living, master, kids, study } = JSON.parse(localStorage.getItem(key)).rooms;
    Object.assign(living, { target: 29.5, temp: 22.3, fan: 5 });
    localStorage.setItem(key, JSON.stringify({ v: 1, rooms: { living, master, kids, study } }));
  });
  await app.reload();
  const migrated = await snapshot(app);
  assert.equal(Object.keys(migrated).length, 8);
  assert.equal(migrated.living.target, 29.5);
  await app.locator('#tempUp').click();
  await app.locator('#tempUp').click();
  assert.equal((await snapshot(panel)).living.target, 30);
  await app.locator('[data-tab="scenes"]').click();
  await app.locator('[data-run="away"]').click();
  await panel.locator('[data-season="离家"][aria-pressed="true"]').waitFor();
  await app.locator('.scene-btn[data-scene="home"]').click();
  await panel.reload();
  const restored = await snapshot(panel);
  assert.equal(restored.study.on, false);
  assert.equal(restored.cinema.mode, 'cool');
  assert.equal(restored.living.target, 25.5);
  assert.equal(restored.living.fan, 5);
  assert.equal(restored.living.temp, 22.3);
});
