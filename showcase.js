(function () {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const root = document.documentElement;
  const themeBtn = $('#appearance'), menuBtn = $('#menu');
  const modes = { heat:['制热','sun'], cool:['制冷','snowflake'], dry:['除湿','droplets'], fan:['送风','wind'] };
  const rooms = {living:'sofa', master:'bed-double', study:'book-open'};
  let roomId = 'living';

  function theme(value) {
    const choices = {system:'sun-moon', dark:'moon', light:'sun'};
    const mode = Object.hasOwn(choices, value) ? value : 'system';
    root.dataset.theme = mode;
    themeBtn.innerHTML = NSIcon(choices[mode], 20);
    all('[data-theme-btn]').forEach(b => b.setAttribute('aria-pressed', b.dataset.themeBtn === mode));
  }
  theme(root.dataset.theme);
  function menus(which) {
    $('#themes').hidden = which !== 'theme';
    $('#nav').classList.toggle('open', which === 'nav');
    themeBtn.setAttribute('aria-expanded', which === 'theme');
    menuBtn.setAttribute('aria-expanded', which === 'nav');
    menuBtn.setAttribute('aria-label', which === 'nav' ? '关闭导航' : '打开导航');
    menuBtn.innerHTML = NSIcon(which === 'nav' ? 'x' : 'menu', 23);
  }
  document.addEventListener('click', e => {
    if (themeBtn.contains(e.target)) menus($('#themes').hidden ? 'theme' : null);
    else if (menuBtn.contains(e.target)) menus($('#nav').classList.contains('open') ? null : 'nav');
    else menus(null);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') menus(null); });
  all('[data-theme-btn]').forEach(b => b.onclick = () => {
    theme(b.dataset.themeBtn);
    try { localStorage.setItem('nuanshu-theme', root.dataset.theme); } catch (error) {}
    themeBtn.focus();
  });
  window.addEventListener('storage', e => { if (e.key === 'nuanshu-theme') theme(e.newValue); });

  // The knob and the inset ticks follow the exact arc used by the meter.
  const track = $('#dialTrack'), length = track.getTotalLength();
  const ticks = [];
  for (let i = 0; i <= 56; i++) {
    const p = track.getPointAtLength(i * length / 56);
    const size = i % 8 === 0 ? 0.108 : 0.055;
    const tick = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    const attrs = {x1:p.x, y1:p.y, x2:p.x+(115-p.x)*size, y2:p.y+(102-p.y)*size};
    for (const [key, v] of Object.entries(attrs)) tick.setAttribute(key, v);
    $('#ticks').appendChild(tick);
    ticks.push(tick);
  }
  const climate = NSRooms.open('showcase', draw);
  const current = () => climate.rooms.find(room => room.key === roomId);
  function draw() {
    const r = current();
    const deg = Math.round(r.target * 10) / 10;
    const progress = (deg - 16) / 14;
    const point = track.getPointAtLength(progress * length);
    const [label,icon] = modes[r.mode];
    $('.climate').dataset.mode = r.on ? r.mode : 'off';
    $('#roomLabel').textContent = r.name;
    $('#roomIcon').innerHTML = NSIcon(rooms[roomId], 20);
    $('#roomIcon').dataset.nsIcon = rooms[roomId];
    $('#temp').textContent = r.temp.toFixed(1) + '°';
    $('#humidity').textContent = r.humidity + '%';
    $('#target').innerHTML = deg.toFixed(1)+'<sup>°</sup>';
    $('#mode').innerHTML = r.on ? NSIcon(icon, 16) + label : '已关闭';
    $('#power').setAttribute('aria-label', r.name+'温控开关');
    $('#power').setAttribute('aria-pressed', r.on);
    $('#decrease').disabled = deg <= 16;
    $('#increase').disabled = deg >= 30;
    $('.meter').setAttribute('stroke-dasharray', progress * 100 + ' 100');
    $('#knob').setAttribute('cx', point.x);
    $('#knob').setAttribute('cy', point.y);
    ticks.forEach((t,i) => t.classList.toggle('hot', i/56 <= progress));
  }
  function update(patch) {
    $('#warning').hidden = climate.set(roomId, patch);
    draw();
  }
  $('#decrease').onclick = () => update({target:current().target - 0.5});
  $('#increase').onclick = () => update({target:current().target + 0.5});
  $('#power').onclick = () => update({on:!current().on});
  all('[data-room]').forEach(b => b.onclick = () => {
    roomId = b.dataset.room;
    all('[data-room]').forEach(t => t.setAttribute('aria-pressed', t === b));
    all('[data-view]').forEach(img => img.classList.toggle('current', img.dataset.view === roomId));
    draw();
  });
  draw();

  const sets = {
    access: [['app-access','服务商访问权限'], ['app-report','月度健康报告']],
    service: [['panel-service','面板预约维修'], ['console-order','服务工单详情']],
    home: [['app-smart','分区摄像头'], ['panel-scenes','全屋场景']]
  };
  const slides = [...Object.values(sets).flat(), ['panel-smart','安防与家居'], ['app-kids','儿童房温控'],
    ['panel-lock','面板锁屏'], ['console-monitor','设备监测'], ['app-login','业主登录'],
    ['app','业主首页'], ['panel','墙面面板'], ['console','项目总览']];
  let index = 0, group = 'access';
  const gallery = $('#gallery');
  function showSlide(i) {
    index = (i + slides.length) % slides.length;
    const [name, label] = slides[index];
    $('#large').src = 'images/' + name + '.webp';
    $('#large').alt = label;
    $('#description').textContent = (index + 1) + ' / ' + slides.length + '　' + label;
    if (!gallery.open) gallery.showModal();
  }
  function preview(key) {
    group = key;
    $('#screens').dataset.layout = key;
    all('.screenshot').forEach((button, i) => {
      const [name,label] = sets[key][i];
      const img = button.querySelector('img');
      img.src = 'images/' + name + '.webp';
      img.alt = label;
      button.setAttribute('aria-label', '放大'+label);
      button.onclick = () => showSlide(slides.findIndex(s => s[0] === name));
    });
  }
  all('details').forEach(d => {
    d.addEventListener('toggle', () => {
      if (!d.open) return;
      all('details').forEach(other => { if (d !== other) other.open = false; });
      preview(d.dataset.gallery);
    });
  });
  preview(group);
  $('#info').onclick = () => $('#about').showModal();
  $('#zoom').onclick = () => $('.screenshot').click();
  $('#prev').onclick = () => showSlide(index - 1);
  $('#next').onclick = () => showSlide(index + 1);
  gallery.onkeydown = e => {
    if (e.key === 'ArrowLeft') showSlide(index - 1);
    if (e.key === 'ArrowRight') showSlide(index + 1);
  };
  all('dialog').forEach(d => {
    d.querySelector('.close').onclick = () => d.close();
    d.addEventListener('click', e => {
      if (e.target !== d) return;
      const box = d.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) d.close();
    });
  });
})();
