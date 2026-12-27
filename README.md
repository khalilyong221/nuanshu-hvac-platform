# 暖枢 NUANSHU · 三端暖通运维平台

业主在手机上预约保养，服务商在中控台派出技师，家人也能从墙面面板报修。暖枢用一套模拟住宅，展示家庭温控、远程授权与上门服务如何在三端协作。

**[体验暖枢](https://khalilzheng.cn/nuanshu-hvac-platform/showcase.html)** · [业主管家](https://khalilzheng.cn/nuanshu-hvac-platform/app.html) · [墙面面板](https://khalilzheng.cn/nuanshu-hvac-platform/panel.html) · [服务商中控台](https://khalilzheng.cn/nuanshu-hvac-platform/console.html) · [官网案例](https://khalilzheng.cn/nuanshu/)

[![暖枢展示页的房间切换、温度设定与三端体验入口](https://khalilzheng.cn/img/ns-showcase.webp)](https://khalilzheng.cn/nuanshu-hvac-platform/showcase.html)

## 动手体验

在同一个浏览器里分别打开上述页面，在业主管家选择「进入演示项目」。建议首次用独立的无痕窗口体验，避免已有操作影响初始状态。

| 场景 | 操作 | 观察结果 |
| --- | --- | --- |
| 房间温控 | 在展示页选择主卧，调高 0.5 ℃。到墙面面板的「2楼 → 主卧」调低一档 | 两边的设定温度同步变化，传感器读数独立保留 |
| 预约派工 | 在管家选择「星海国际公寓 → 一键预约」，提交后在中控台「服务工单」打开 `BK-` 开头的记录 | 确认预约并派技师，管家服务页显示技师和进度。技师出发后，业主无法再取消 |
| 远程授权 | 在管家「服务商访问权限」选择仅监测，从中控台发起远程调节申请 | 业主可以允许或拒绝。临时授权有效期为 2 小时，到期后关闭远程调节 |

页面使用演示身份和本地数据。登录不会发送真实短信，控制指令、摄像头和工单不会连接住宅设备或真实服务商。请只填写虚构信息。

## 系统架构

```mermaid
flowchart TB
  accTitle: 暖枢业务页面与共享状态
  Show["展示页"] --> Rooms["房间与场景"]
  App["业主管家"] --> Rooms
  Panel["墙面面板"] --> Rooms
  App --> Family["家庭与预约"]
  Panel --> Family
  Console["服务商中控台"] --> Family
  App --> Ops["普通工单与故障"]
  Console --> Ops
  Rooms <--> Store[("同源 localStorage")]
  Family <--> Store
  Ops <--> Store
  Energy["可选用电接口"] -.->|ns-bridge.js| Console
  classDef ui fill:#fff0de,stroke:#bb773a,color:#623309
  classDef logic fill:#e8f1fb,stroke:#57799a,color:#173956
  classDef state fill:#ddf4eb,stroke:#388471,color:#123e35
  class Show,App,Panel,Console ui
  class Rooms,Family,Ops logic
  class Store,Energy state
```

[展示页](showcase.js)与三个业务页面共用部分状态。页面通过同源存储和 `storage` 事件接收其他标签页的变更。不同设备或浏览器之间没有云端同步。[数据链路报告](https://khalilzheng.cn/nuanshu-hvac-platform/pipeline.html)使用独立的模拟数据，用于解释现场采集到界面展示的过程。

## 技术设计

| 设计问题 | 实现与取舍 |
| --- | --- |
| 房间切换会不会改写测量值？ | [ns-rooms.js](ns-rooms.js)分别维护设定值与传感器读数。管家可以调节 4 个常用房间，面板覆盖 8 个房间。离家场景将 8 个房间设为制热 18 ℃，回家场景恢复各房间默认设置 |
| 多端提交会不会重复派工？ | [ns-bookings.js](ns-bookings.js)在写入前重读家庭数据，按家庭、服务类型、日期和时段检查有效预约。中控台从同一条预约生成工单视图，派单、出发、完工共享进度 |
| 同一设备还有巡检单时，复位故障会关掉哪一张？ | [ns-operations.js](ns-operations.js)管理普通工单及旧数据迁移。中控台按故障编号关联维修单，远程复位后保留无关巡检单 |
| 谁能看到家庭数据？ | [管家](app.html)按家庭设置「持续监测 + 远程调节」「仅监测」或「不共享」。[中控台](console.html)随授权变化更新可见范围。绑定解除后原场景失效，授权保存失败时恢复原状态 |
| 用电接口不可用时怎么办？ | [ns-bridge.js](ns-bridge.js)读取 `/api/energy24h`，要求 `values` 含 24 个非负有限数值，提供单位时须为 kWh。校验成功后中控台重绘并标注来源，否则沿用内置演示数据 |

<details>
<summary>三端操作、统计口径与展示边界</summary>

- **服务商中控台**展示六个区域运营中心。地图颜色表示设备状态，点位大小表示规模，地图只标出部分重点项目和绑定家庭。全网汇总在六个区域基数上叠加独立家庭和新增设备，最近 12 个月按浏览器本地月份排列。设备关机和网络离线分别统计。
- **家庭与服务**由服务商建档、录入设备和绑定业主。业主可切换家庭、修改名称和地址、提交增删申请。示范住宅星海国际公寓有 12 台设备，支持完整场景、历史数据和月度健康报告。普通家庭的开关状态按家庭保存。
- **能耗与安防**提供今日、近 7 天和近 30 天的用电曲线、分时电价及管家用气分析。窗帘和灯光可以调节开度与亮度。面板有四路摄像头示意图，花园默认开启隐私模式。关闭某路后管家和面板均隐藏对应画面。
- **墙面面板**采用 16∶10 触控布局。儿童锁限制本机设备控制和场景执行，仍可浏览报警和申请服务，不影响管家。空闲锁屏可选 10 分钟、20 分钟或从不。锁屏和儿童锁均无需密码。
- **门店展示**可在中控台切换全屏，隐藏管理入口、通知和住宅名称。退出后从「项目与待办」继续处理业务。全屏模式仅调整展示内容，不能替代身份验证。

</details>

<details>
<summary>界面图集与版本演进</summary>

[展示页图集](https://khalilzheng.cn/nuanshu-hvac-platform/showcase.html)收录 14 张实际演示截图。可直接查看[服务商监控](images/console-monitor.webp)、[业主授权](images/app-access.webp)和[面板锁屏](images/panel-lock.webp)。[早期三端合一原型](https://khalilzheng.cn/nuanshu-hvac-platform/legacy.html)保留作设计对照。

</details>

## 本地运行与测试

项目使用原生 HTML、CSS 和 JavaScript，无需构建。保留 HTML、`showcase.css`、`showcase.js`、`ns-*.js`、`images/`、`fonts/` 和 `og-cover.png` 的相对路径。在仓库根目录启动静态服务。

```sh
python -m http.server 8080 --bind 127.0.0.1
```

从[本地展示页](http://127.0.0.1:8080/showcase.html)进入三个业务页面，保持协议、主机名和端口一致。直接双击文件时，浏览器可能隔离各页的存储。

[回归测试](tests/)使用 Node.js 22+、Playwright 与 Chromium，按用例隔离浏览器存档并拦截外部请求。已安装 Chrome 时可用 `CHROME_PATH` 指定可执行文件。

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node --test --test-concurrency=1 "tests/*.test.cjs"
```

单独执行 `node --test tests/qa-regression.test.cjs` 可复测家庭绑定、撤权、儿童锁、建档、工单、统计和地图等 14 项场景。

## 原创者与版权

**[Khalil Zheng](https://github.com/khalilyong221)** · [个人作品集](https://khalilzheng.cn/)

原创工作包括暖通业务建模、三端交互设计与前端实现，开发使用 Claude 和 Codex 辅助。房间、场景和摄像头画面为 AI 生成的静态示意图。远程授权、健康报告和预约流程分别参考 Trane Diagnostics / Daikin SkyportCare、Sensi Predict 和 Resideo Pro-IQ。

© 2026 Khalil Zheng。保留对本项目原创部分的权利。项目未另行授予开源许可。省界及南海诸岛数据来自阿里云 DataV.GeoAtlas。图标与字体沿用各自许可，详见 [Lucide 与 Feather](ns-icons.js)、[IBM Plex](fonts/OFL-IBM-Plex.txt) 和 [Oswald](fonts/OFL-Oswald.txt)。
