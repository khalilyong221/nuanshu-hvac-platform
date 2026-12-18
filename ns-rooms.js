// 小程序和面板共用同一户演示住宅。房间是否在某页显示，不影响全屋场景的执行范围。
window.NSRooms = (function () {
  'use strict';
  var storageKey = 'nuanshu-rooms-v1';
  var defaults = [
    { key:'living', name:'客厅', floor:'1楼', icon:'🛋', on:true, temp:24.8, humidity:62, target:25.5, mode:'heat', fan:3, auto:false },
    { key:'elder', name:'老人房', floor:'1楼', icon:'👴', on:true, temp:25.9, humidity:55, target:25.5, mode:'heat', fan:2, auto:true },
    { key:'tea', name:'茶室', floor:'1楼', icon:'🍵', on:true, temp:23.6, humidity:52, target:23.8, mode:'heat', fan:2, auto:false },
    { key:'lounge', name:'休闲厅', floor:'1楼', icon:'🎮', on:true, temp:24.0, humidity:54, target:24.1, mode:'heat', fan:1, auto:false },
    { key:'master', name:'主卧', floor:'2楼', icon:'🛏', on:true, temp:24.9, humidity:56, target:25.1, mode:'heat', fan:2, auto:true },
    { key:'kids', name:'儿童房', floor:'2楼', icon:'🧸', on:true, temp:25.3, humidity:58, target:25.5, mode:'heat', fan:1, auto:true },
    { key:'study', name:'书房', floor:'2楼', icon:'📖', on:false, temp:22.0, humidity:50, target:23.8, mode:'heat', fan:2, auto:false },
    { key:'cinema', name:'影视厅', floor:'-1楼', icon:'🎬', on:true, temp:20.8, humidity:58, target:20.8, mode:'cool', fan:2, auto:false }
  ];
  function wholeHome(target) {
    return defaults.map(function (r) { return [r.key, target]; });
  }
  var away = { key:'away', label:'离家', icon:'🚪', desc:'全屋 18℃ 制热待机', rooms:wholeHome(18), mode:'heat' };
  var scenes = [
    { key:'home', label:'回家', icon:'🏠', desc:'恢复各房间默认温度、模式与开关', restore:true,
      rooms:defaults.map(function (r) { return [r.key, r.target]; }) },
    away,
    { key:'sleep', label:'睡眠', icon:'🌙', desc:'主卧 23℃ · 儿童房 24℃', rooms:[['master',23],['kids',24]] },
    { key:'eco', label:'节能', icon:'🌿', desc:'客厅 27℃ · 主卧 26℃', rooms:[['living',27],['master',26]] },
    { key:'movie', label:'观影', icon:'🎬', desc:'影视厅 25℃', rooms:[['cinema',25]] },
    { key:'cook', label:'烹饪', icon:'🍳', desc:'客厅 26℃', rooms:[['living',26]] }
  ];
  var presets = [
    { key:'summer', label:'夏季回家', mode:'cool', rooms:wholeHome(26) },
    { key:'winter', label:'冬季回家', mode:'heat', rooms:wholeHome(25.5) },
    { key:'mild', label:'春秋过渡', mode:'fan', rooms:wholeHome(24) },
    away
  ];
  function open(source, onRemoteChange) {
    var rooms = defaults.map(function (r) { return Object.assign({}, r); });
    var active = null;

    // 兼容只有四间房的旧缓存。保留对象引用，让小程序只持有常用房间的视图。
    function read() {
      var state;
      try { state = JSON.parse(localStorage.getItem(storageKey)); } catch (e) { return true; }
      var saved = state && state.rooms || {};
      active = state && state.scene;
      rooms.forEach(function (r, i) {
        var base = defaults[i], s = saved[r.key] || {};
        ['on', 'auto'].forEach(function (k) { r[k] = typeof s[k] === 'boolean' ? s[k] : base[k]; });
        ['temp', 'humidity'].forEach(function (k) { r[k] = Number.isFinite(s[k]) ? s[k] : base[k]; });
        r.mode = ['heat','cool','fan','dry'].includes(s.mode) ? s.mode : base.mode;
        r.target = Number.isFinite(s.target) && s.target >= 16 && s.target <= 30 ? s.target : base.target;
        r.fan = Number.isInteger(s.fan) && s.fan >= 1 && s.fan <= 5 ? s.fan : base.fan;
      });
      return rooms.every(function (r) { return saved[r.key]; });
    }
    function save(sceneKey) {
      active = sceneKey;
      var state = { v:1, source:source, updatedAt:Date.now(), scene:active, rooms:{} };
      rooms.forEach(function (r) {
        state.rooms[r.key] = { on:r.on, target:r.target, mode:r.mode, fan:r.fan, auto:r.auto,
          temp:r.temp, humidity:r.humidity };
      });
      try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch (e) { return false; }
      return true;
    }
    // 每次只改本次命令涉及的字段，保留另一端刚写入的风速、模式等。
    function set(key, patch) {
      read();
      var r = rooms.find(function (item) { return item.key === key; });
      if (typeof patch.on === 'boolean') r.on = patch.on;
      if (patch.mode) r.mode = patch.mode;
      if (Number.isFinite(patch.target)) r.target = Math.max(16, Math.min(30, patch.target));
      if (patch.fan) r.fan = patch.fan;
      if (typeof patch.auto === 'boolean') r.auto = patch.auto;
      return save(null);
    }
    function run(scene) {
      read();
      scene.rooms.forEach(function (pair) {
        var i = rooms.findIndex(function (r) { return r.key === pair[0]; });
        var r = rooms[i];
        r.on = scene.restore ? defaults[i].on : true;
        r.mode = scene.restore ? defaults[i].mode : scene.mode || r.mode;
        r.target = pair[1]; // 设定值与传感器实测值相互独立。
      });
      return save(scene.key);
    }
    if (!read()) save(active);
    window.addEventListener('storage', function (event) {
      if (event.key !== storageKey && event.key !== null) return;
      read();
      onRemoteChange();
    });
    return { rooms:rooms, set:set, run:run, active:function () { return active; } };
  }
  return { open:open, scenes:scenes, presets:presets };
})();
