/* 只存服务商工单与处理结果。预约由家庭数据生成，不复制到这里。 */
window.NSOperations = (function () {
  'use strict';
  var key = 'nuanshu-operations-v1';

  function read() {
    try {
      var value = JSON.parse(localStorage.getItem(key));
      if (value && value.v === 1 && Array.isArray(value.orders) && value.resolved &&
          Number.isSafeInteger(value.nextId)) return value;
    } catch (e) {}
    return null;
  }

  // 旧版只有操作日志。只在没有新记录时识别服务商的完成记录，不匹配申请原因。
  function resolutions(home) {
    var saved = read();
    if (saved) return saved.resolved;
    var migrated = {};
    var log = home && home.access && home.access.log || [];
    log.forEach(function (entry) {
      if (/^远程完成：下调地暖供水温度设定/.test(entry.text)) migrated.f1 = entry.t;
      if (/^远程完成：远程校准书房风机盘管/.test(entry.text)) migrated.f6 = entry.t;
    });
    return migrated;
  }

  function save(orders, resolved, nextId) {
    var ordinary = orders.filter(function (order) { return !order.booking; });
    localStorage.setItem(key, JSON.stringify({ v:1, orders:ordinary, resolved:resolved, nextId:nextId }));
  }

  return { key:key, read:read, save:save, resolutions:resolutions };
})();
