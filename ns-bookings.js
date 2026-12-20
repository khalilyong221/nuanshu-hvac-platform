// 预约只存放在家庭记录里。中控台的 BK 工单由同一条预约派生，不单独保存。
window.NSBookings = (function(){
  'use strict';
  var key = 'nuanshu-homes-v1';
  var labels = { pending:'待确认', confirmed:'已确认', progress:'上门中', done:'已完成', cancelled:'已取消' };
  var toOrder = { pending:'pending', confirmed:'accepted', progress:'progress', done:'done' };
  var next = { pending:'confirmed', confirmed:'progress', progress:'done' };
  var slots = ['上午 9:00–12:00', '下午 14:00–18:00'];

  function defaultHomes(){
    return { v:1, homes:[
      { id:'h-xh', code:'HM-20230120-01', name:'我的一号家', province:'上海', city:'上海', lon:121.60, lat:31.20, dealer:'dl-hd',
        address:'星海国际公寓 3栋 2703', houseType:'公寓', area:168, rooms:4, projectId:'p1', devices:[], bindings:['18888888888'], createdAt:'2023-01-20', updatedAt:null },
      { id:'h-bj', code:'HM-20251108-02', name:'滨江花园的家', province:'浙江', city:'杭州', lon:120.10, lat:30.30, dealer:'dl-hd',
        address:'滨江花园 5栋 1202', houseType:'叠墅 / 复式', area:138, rooms:4, projectId:null,
        devices:[ {id:'bj1',type:'空调主机',room:'全屋'}, {id:'bj2',type:'地暖主机',room:'全屋'}, {id:'bj3',type:'新风机组',room:'全屋'}, {id:'bj4',type:'风机盘管',room:'客厅'}, {id:'bj5',type:'风机盘管',room:'主卧'} ],
        bindings:['18888888888'], createdAt:'2025-11-08', updatedAt:null },
      { id:'h-jl', code:'HM-20260315-03', name:'锦里新居', province:'四川', city:'成都', lon:104.02, lat:30.68, dealer:'dl-xn',
        address:'锦里花园 2栋 801', houseType:'公寓', area:96, rooms:3, projectId:null,
        devices:[ {id:'jl1',type:'空调主机',room:'客厅'}, {id:'jl2',type:'风机盘管',room:'主卧'}, {id:'jl3',type:'生活热水机',room:'厨房'}, {id:'jl4',type:'除湿机',room:'卫生间'} ],
        bindings:['18888888888'], createdAt:'2026-03-15', updatedAt:null }
    ], requests:[], bookings:[] };
  }

  function pad(n){ return String(n).padStart(2, '0'); }
  function dateKey(d){ return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()); }
  function now(){
    var d = new Date();
    return dateKey(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function nextDays(){
    var days = [], d = new Date();
    for(var i = 1; i <= 6; i++){
      var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
      days.push({ value:dateKey(x), label:(x.getMonth()+1) + '月' + x.getDate() + '日 周' + '日一二三四五六'[x.getDay()] });
    }
    return days;
  }

  // 按最新存储校验操作，旧窗口的按钮不能覆盖已完成或已取消的预约。
  function update(change){
    try {
      var raw = localStorage.getItem(key);
      var data = raw === null ? defaultHomes() : JSON.parse(raw);
      if(!data || data.v !== 1 || !Array.isArray(data.homes) || !Array.isArray(data.requests))
        return '无法读取家庭信息，预约未保存';
      if(!data.bookings) data.bookings = [];
      var error = change(data);
      if(error) return error;
      localStorage.setItem(key, JSON.stringify(data));
      return null;
    } catch(e) {
      return '无法保存预约，请检查浏览器本地存储';
    }
  }
  function bound(home, phone){
    return home && home.bindings.some(function(p){ return p === phone || (p === '13800002703' && phone === '18888888888'); });
  }
  function create(input){
    return update(function(data){
      var h = data.homes.find(function(x){ return x.id === input.homeId; });
      if(!bound(h, input.phone)) return '当前账号未绑定此家庭，无法提交预约';
      var day = nextDays().find(function(d){ return d.value === input.date; });
      if(!day || slots.indexOf(input.slot) < 0) return '请重新选择有效的上门时间';
      var duplicate = data.bookings.some(function(b){
        return b.homeId === h.id && b.type === input.type && b.date === input.date &&
          b.slot === input.slot && (canCancel(b) || b.status === 'progress');
      });
      if(duplicate) return '该家庭在此时段已有同类预约，请勿重复提交';
      var id;
      do { id = 'b' + crypto.getRandomValues(new Uint32Array(1))[0].toString(36).padStart(7,'0'); }
      while(data.bookings.some(function(b){ return b.id === id; }));
      data.bookings.push({
        id:id, homeId:h.id, phone:input.phone, type:input.type, date:day.value, dateLabel:day.label,
        slot:input.slot, note:input.note.trim(), source:input.source, status:'pending', tech:null,
        createdAt:now(), confirmedAt:null
      });
    });
  }
  function canCancel(b){ return b.status === 'pending' || b.status === 'confirmed'; }
  function cancel(id, phone){
    return update(function(data){
      var b = data.bookings.find(function(x){ return x.id === id; });
      if(!b || b.phone !== phone || !canCancel(b)) return '预约状态已更新，无法取消';
      if(!bound(data.homes.find(function(x){ return x.id === b.homeId; }), phone)) return '当前账号未绑定此家庭';
      b.status = 'cancelled';
      b.cancelledAt = now();
    });
  }
  function advance(id, orderStage, tech){
    return update(function(data){
      var b = data.bookings.find(function(x){ return x.id === id; });
      if(!b || !next[b.status] || toOrder[next[b.status]] !== orderStage) return '预约状态已更新，请重新确认';
      b.status = next[b.status];
      if(b.status === 'confirmed'){ b.tech = tech; b.confirmedAt = now(); }
      if(b.status === 'progress') b.departedAt = now();
      if(b.status === 'done') b.completedAt = now();
    });
  }

  return { defaultHomes:defaultHomes, labels:labels, toOrder:toOrder, slots:slots, nextDays:nextDays,
    create:create, canCancel:canCancel, cancel:cancel, advance:advance };
})();
