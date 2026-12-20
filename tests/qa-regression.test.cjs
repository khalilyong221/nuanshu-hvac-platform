const assert = require('node:assert/strict');
const { scenario } = require('./browser.cjs');

const tab = (page, name) => page.click('[data-tab="' + name + '"]');
const targets = page => page.evaluate(() =>
  Object.values(JSON.parse(localStorage.getItem('nuanshu-rooms-v1')).rooms).map(r => r.target)
);
const records = page => page.evaluate(() =>
  JSON.parse(localStorage.getItem('nuanshu-homes-v1')).bookings
);
async function book(app, desk) {
  const count = await desk.locator('[data-bkid]').count();
  await app.click('[data-bk-open="h-xh"]');
  await app.click('#bkSubmit');
  await desk.waitForFunction(n => document.querySelectorAll('[data-bkid]').length > n, count);
}
async function openBindings(desk) {
  await desk.click('[data-overview="projects"]');
  await desk.click('.project-row[data-id="p1"]');
}
async function unbindOwner(desk) {
  desk.once('dialog', dialog => dialog.accept());
  await desk.click('[data-hb-unbind="h-xh|18888888888"]');
}

scenario('01 未绑定家庭时不能操作场景或查看示范住宅的历史', async ({app, panel}) => {
  await tab(app, 'me');
  app.once('dialog', dialog => dialog.accept());
  await app.click('#meLogout');
  await app.fill('#lgPhone', '18800001001');
  await app.check('#lgAgree');
  await app.click('#lgSubmit');
  const empty = app.getByText('该账号暂未绑定家庭', {exact:true});
  await empty.waitFor();
  const before = await targets(panel);
  await tab(app, 'scenes');
  assert.equal(await app.locator('[data-run], #addSceneBtn').count(), 0);
  await tab(app, 'history');
  assert.ok(await empty.isVisible());
  assert.deepEqual(await targets(panel), before);
});

scenario('02 云控解绑后立即退出场景页，旧按钮不能改变原家庭温度', async ({app, consolePage:desk, panel}) => {
  await tab(app, 'scenes');
  const away = await app.locator('[data-run="away"]').elementHandle();
  const before = await targets(panel);
  await openBindings(desk);
  await unbindOwner(desk);
  await app.waitForSelector('[data-run="away"]', {state:'detached'});
  await away.evaluate(button => button.click());
  assert.deepEqual(await targets(panel), before);
});

scenario('03 儿童锁跨刷新生效，保留浏览和解锁入口', async ({panel}) => {
  await tab(panel, 'me');
  await panel.click('#hpLock');
  await panel.reload();
  assert.ok(await panel.isDisabled('[data-season="离家"]'));
  await panel.click('.hp-roomcard[data-room="living"]');
  assert.ok(await panel.isDisabled('#hpRoomPwr'));
  assert.ok(await panel.isDisabled('#hpTempUp'));
  await tab(panel, 'smart');
  assert.ok(await panel.isDisabled('#hsLock'));
  await tab(panel, 'scenes');
  assert.ok(await panel.isDisabled('[data-scene="away"]'));
  await tab(panel, 'me');
  await panel.click('#hpLock');
  await tab(panel, 'home');
  await panel.click('[data-season="离家"]');
  assert.deepEqual(await targets(panel), Array(8).fill(18));
});

scenario('04 家庭存储失败时提示撤权失败且恢复原授权', async ({app, consolePage:desk}) => {
  await tab(app, 'me');
  await app.click('#meAccess');
  await app.evaluate(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if(key === 'nuanshu-homes-v1') throw new DOMException('Quota', 'QuotaExceededError');
      return save.call(this, key, value);
    };
  });
  app.once('dialog', dialog => dialog.accept());
  await app.click('[data-ac-level="none"]');
  assert.match(await app.innerText('#toast'), /保存失败/);
  assert.equal(await app.getAttribute('[data-ac-level="monitor"]', 'aria-checked'), 'true');
  assert.equal(await desk.locator('.device-row[data-id="d3"]').count(), 1);
});

scenario('05 全屏隐藏预约通知和住宅名称，退出后仍能查看待办', async ({app, consolePage:desk}) => {
  await desk.click('#presentMap');
  await desk.locator('html.is-presenting').waitFor();
  await book(app, desk);
  assert.doesNotMatch(await desk.innerText('body'), /我的一号家|业主预约：/);
  assert.equal(await desk.locator('.pin[aria-label*="滨江花园"]').count(), 0);
  await desk.click('#presentMap');
  await desk.click('[data-overview="projects"]');
  assert.match(await desk.innerText('[data-bkid]'), /我的一号家/);
  assert.equal(await desk.locator('.pin[aria-label*="滨江花园"]').count(), 1);
});

scenario('06 收到业主预约后建档表单仍保留输入', async ({app, consolePage:desk}) => {
  await desk.click('[data-overview="projects"]');
  await desk.click('#hbNewHome');
  await desk.fill('#nhName', '测试样板房');
  await desk.fill('#nhPhone', '18800001001');
  await desk.fill('#nhAddress', '样板房三号楼');
  await book(app, desk);
  assert.equal(await desk.inputValue('#nhName'), '测试样板房');
  assert.equal(await desk.inputValue('#nhPhone'), '18800001001');
  assert.equal(await desk.inputValue('#nhAddress'), '样板房三号楼');
});

async function createHome(d) {
  await d.click('[data-overview="projects"]');
  await d.click('#hbNewHome');
  await d.fill('#nhPhone', '18800001001');
  await d.fill('#nhName', '杭州样板房');
  await d.fill('#nhAddress', '测试小区5栋502室');
  await d.selectOption('#nhProvince',{label:'浙江'});
  await d.selectOption('#nhCity',{label:'杭州'});
  await d.fill('#nhArea', '128');
  await d.click('#nhCreate');
  await d.click('[data-overview="network"]');
}

scenario('07 面板按家庭新绑定的业主报修', async ({consolePage: d, panel: p}) => {
  await openBindings(d);
  await d.fill('#hbPhone-h-xh', '18800001001');
  await d.click('[data-hb-bind="h-xh"]');
  await tab(p, 'service');
  await p.click('#hpEscalateBtn');
  await p.locator('#hpContact option[value="18800001001"]').waitFor({state:'attached'});
  assert.equal(await p.inputValue('#hpContact'), '');
  await p.click('#hpSubmitRepair');
  assert.equal((await records(p)).length, 0);
  await unbindOwner(d);
  await p.waitForFunction(() => document.querySelector('#hpContact').value === '18800001001');
  await p.click('#hpSubmitRepair');
  const bookings = await records(p);
  assert.equal(bookings[0]?.phone, '18800001001');
});

scenario('08 新家庭计入建档当月，跨年月份滚动', async ({consolePage: d}) => {
  await d.clock.setFixedTime(new Date(2027, 0, 10, 12));
  await d.reload();
  const before = Number(await d.innerText('.tm-col.last .tm-v'));
  await createHome(d);
  assert.match(await d.innerText('.tm-axis'), /26-02[\s\S]*27-01/);
  assert.equal(Number(await d.innerText('.tm-col.last .tm-v')), before+1);
});

scenario('09 全网和华东均统计新家庭的设备且刷新不重复累加', async ({consolePage: d}) => {
  const counts = () => d.evaluate(() => {
    const total = document.querySelectorAll('#kpiRow .value')[1].textContent;
    const east = document.querySelector('.dealer-row[data-id="dl-hd"] .dr').textContent;
    return [Number(total.replaceAll(',', '')), Number(east.match(/([0-9]+)\s*台/)[1])];
  });
  const old = await counts();
  await createHome(d);
  assert.deepEqual(await counts(), old.map(n => n+3));
  await d.reload();
  assert.deepEqual(await counts(), old.map(n => n+3));
});

scenario('10 普通家庭设备同步到已打开的页面且刷新后仍保留', async ({app: a, open}) => {
  const b = await open('app');
  async function pick(p) {
    await p.click('#hmBar');
    await p.click('[data-hm-pick="h-bj"]');
  }
  await pick(a);
  await pick(b);
  await a.locator('[data-dev]').first().click();
  await b.reload();
  await pick(b);
  assert.equal(await b.locator('[data-dev]').first().getAttribute('aria-checked'), 'false');
  await b.locator('[data-dev]').first().click();
  await a.waitForFunction(() => document.querySelector('[data-dev]').getAttribute('aria-checked') === 'true');
  assert.equal(await a.locator('[data-dev]').first().getAttribute('aria-checked'), 'true');
});

scenario('11 自定义场景刷新后可以再次执行', async ({app: a}) => {
  await tab(a, 'scenes');
  await a.click('#addSceneBtn');
  await a.fill('#scName', '周末早晨');
  await a.check('[data-broom="living"]');
  await a.click('#scSave');
  await a.reload();
  await tab(a, 'scenes');
  const item = a.locator('.scene-list-item').filter({hasText:'周末早晨'});
  assert.equal(await item.count(), 1);
  await item.locator('[data-run]').click();
  assert.equal((await targets(a))[0], 24);
});

scenario('12 重复预约不产生新工单，不同时段可分别取消', async ({app: a, consolePage: d}) => {
  await book(a, d);
  await a.click('[data-bk-open="h-xh"]');
  await a.click('#bkSubmit');

  assert.equal((await records(a)).length, 1);
  assert.match(await a.innerText('#toast'), /已有同类预约/);
  await a.locator('[data-bk-slot]').last().click();
  await a.click('#bkSubmit');
  await tab(a, 'service');
  assert.equal(await a.locator('[data-bk-cancel]').count(), 2);
  a.once('dialog', x => x.accept());
  await a.locator('[data-bk-cancel]').last().click();
  assert.equal((await records(a)).filter(b => b.status==='pending').length, 1);
  await d.reload();
  assert.equal(await d.locator('.order-row[data-id^="BK-"]').count(), 1);
});

scenario('13 仅看正常时清除已选故障项目', async ({consolePage: d}) => {
  await d.click('#projectMap .pin[aria-label^="星海国际公寓"]');
  await d.click('[data-mfilter="good"]');
  assert.doesNotMatch(await d.innerText('#mapCard'), /星海国际公寓/);
  assert.equal(await d.locator('.pin.sel.dim').count(), 0);
});

scenario('14 小户型地图显示实际平方米', async ({consolePage: d}) => {
  await createHome(d);
  assert.match(await d.innerText('#mapCard'), /128\s*面积\s*m²|128\s*m²/);
});
