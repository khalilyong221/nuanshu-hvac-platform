const assert = require('node:assert/strict');
const { scenario } = require('./browser.cjs');

async function submitBooking(app) {
  await app.locator('[data-bk-open="h-xh"]').click();
  await app.locator('#bkSubmit').click();
  await app.locator('.nav-btn[data-tab="service"]').click();
  await app.locator('.dl-booking').filter({ hasText: '待确认' }).waitFor();
}

async function openBookingOrder(page) {
  await page.locator('[data-section="orders"]').click();
  await page.locator('.order-row[data-id^="BK-"]').click();
  return page.locator('#orderDetailPanel');
}

scenario('预约只有一个接单入口，技师和上门进度跨端同步并在刷新后保留', async ({ app, consolePage }) => {
  await submitBooking(app);
  const detail = await openBookingOrder(consolePage);
  const dispatch = detail.getByRole('button', { name: /派技师/ });
  assert.equal(await dispatch.count(), 1);
  await dispatch.click();
  const card = app.locator('.dl-booking');
  await card.filter({ hasText: '已确认' }).waitFor();
  const tech = (await card.innerText()).match(/.师傅/)[0];
  assert.ok((await detail.innerText()).includes(tech));
  await detail.getByRole('button', { name: /技师出发/ }).click();
  await card.filter({ hasText: '上门中' }).waitFor();
  assert.equal(await card.locator('[data-bk-cancel]').count(), 0);
  await consolePage.reload();
  await openBookingOrder(consolePage);
  assert.match(await detail.locator('.step.active').innerText(), /上门中/);
  assert.ok((await detail.innerText()).includes(tech));
});

scenario('服务页更新已完成预约，旧取消按钮不能改写完工记录', async ({ app, consolePage }) => {
  await submitBooking(app);
  const oldCancel = await app.locator('[data-bk-cancel]').elementHandle();
  const detail = await openBookingOrder(consolePage);
  await detail.getByRole('button', { name: /确认预约并派技师/ }).click();
  await detail.getByRole('button', { name: /技师出发/ }).click();
  await detail.getByRole('button', { name: /标记已完成/ }).click();
  app.once('dialog', dialog => dialog.accept());
  await oldCancel.evaluate(button => button.click());
  const status = await app.evaluate(() => JSON.parse(localStorage.getItem('nuanshu-homes-v1')).bookings[0].status);
  assert.equal(status, 'done');
  await app.locator('.dl-booking').waitFor({ state: 'hidden' });
  await consolePage.reload();
  await openBookingOrder(consolePage);
  assert.match(await detail.locator('.step.active').innerText(), /已完成/);
});

scenario('面板一键求助写入同一家庭，描述按文本显示，可由业主取消', async ({ app, panel, consolePage }) => {
  await panel.locator('.hp-navbtn[data-tab="service"]').click();
  await panel.locator('#hpEscalateBtn').click();
  await panel.locator('#hpDesc').fill('卧室 <二楼> 无热风');
  await panel.locator('#hpSubmitRepair').click();
  const detail = await openBookingOrder(consolePage);
  assert.match(await detail.innerText(), /卧室 <二楼> 无热风/);
  await app.locator('.dl-booking').filter({ hasText: '故障维修' }).waitFor();
  app.once('dialog', dialog => dialog.accept());
  await app.locator('[data-bk-cancel]').click();
  await detail.waitFor({ state: 'hidden' });
  await panel.reload();
  await panel.locator('.hp-navbtn[data-tab="me"]').click();
  await panel.locator('.hp-maint-row').filter({ hasText: '已取消' }).waitFor();
});

scenario('升级前已确认的预约保留原技师并能从上门阶段继续', async ({ app, consolePage }) => {
  await app.evaluate(() => {
    const data = window.NSBookings.defaultHomes();
    data.bookings = [{ id:'b1234abcd', homeId:'h-xh', phone:'18888888888', type:'年度保养',
      date:'2026-12-22', dateLabel:'12月22日', slot:'上午 9:00–12:00', note:'',
      source:'业主端', status:'confirmed', tech:'张师傅', createdAt:'2026-12-15', confirmedAt:'2026-12-16' }];
    localStorage.setItem('nuanshu-homes-v1', JSON.stringify(data));
  });
  await consolePage.reload();
  const detail = await openBookingOrder(consolePage);
  assert.match(await detail.innerText(), /张师傅/);
  await detail.getByRole('button', { name:/技师出发/ }).click();
  await app.reload();
  await app.locator('.dl-booking').filter({ hasText:'上门中' }).waitFor();
  assert.match(await app.locator('.dl-booking').innerText(), /张师傅/);
});
