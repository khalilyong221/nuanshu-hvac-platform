const assert = require('node:assert/strict');
const { scenario } = require('./browser.cjs');

scenario('经销商首页在常用横屏上优先展示完整地图和六个大区', async ({consolePage: desk}) => {
  for (const [width,height] of [[1366,768],[1440,900],[1920,1080],[2560,1440],[3840,2160]]) {
    await desk.setViewportSize({width,height});
    const layout = await desk.evaluate(() => {
      const stage = document.querySelector('#mapStage').getBoundingClientRect();
      const map = document.querySelector('#projectMap');
      const v = map.viewBox.baseVal, matrix = map.getScreenCTM();
      const a = new DOMPoint(v.x,v.y).matrixTransform(matrix);
      const b = new DOMPoint(v.x+v.width,v.y+v.height).matrixTransform(matrix);
      return {
        stage:stage.width*stage.height/(innerWidth*innerHeight),
        map:(b.y-a.y)*(b.x-a.x)/(innerWidth*innerHeight),
        fits:a.x>=0 && a.y>=0 && b.x<=innerWidth && b.y<=innerHeight,
        overflow:document.documentElement.scrollWidth-innerWidth,
        clipped:[...document.querySelectorAll('.ck-metrics,.ck-dealers')].some(el =>
          el.scrollHeight > el.clientHeight+1 || el.scrollWidth > el.clientWidth+1),
        regions:[...document.querySelectorAll('.dealer-row')].filter(el => {
          const r=el.getBoundingClientRect();
          return r.height && r.bottom<=innerHeight && r.right<=innerWidth;
        }).length
      };
    });
    assert.ok(layout.stage > .50 && layout.map > .38, width+' '+JSON.stringify(layout));
    assert.ok(layout.fits);
    assert.equal(layout.clipped, false, width+'px');
    assert.equal(layout.overflow, 0);
    assert.equal(layout.regions, 6);
  }
  await desk.setViewportSize({width:390,height:844});
  assert.equal(await desk.evaluate(() => document.documentElement.scrollWidth),390);
  assert.ok(await desk.locator('#projectPanel').isVisible());
});

scenario('大屏展示可退出，区域筛选与待办和项目详情仍能操作', async ({consolePage: desk}) => {
  await desk.click('#presentMap');
  await desk.locator('html.is-presenting').waitFor();
  await desk.click('#presentMap');
  await desk.locator('html:not(.is-presenting)').waitFor();
  await desk.locator('.network-labels [role="button"]').filter({ hasText:'上海' }).click();
  assert.match(await desk.textContent('#mapScope'), /华东/);
  await desk.click('[data-overview="projects"]');
  assert.ok(await desk.locator('#pendingList').isVisible());
  await desk.click('#presentMap');
  await desk.locator('html.is-presenting').waitFor();
  assert.equal(await desk.locator('#pendingList').isVisible(), false);
  await desk.keyboard.press('Escape');
  await desk.locator('#pendingList').waitFor();
  await desk.click('.project-row[data-id="p1"]');
  await desk.click('#crumbBack');
  await desk.click('[data-overview="network"]');
  await desk.click('.dealer-row[data-id="dl-hd"]');
  assert.equal(await desk.textContent('#mapScope'),'全国');
  await desk.click('#projectMap .pin[aria-label^="星海国际公寓"]');
  await desk.click('#mcDetail');
  assert.ok(await desk.locator('#crumbBack').isVisible());
});
