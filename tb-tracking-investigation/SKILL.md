---
name: tb-tracking-investigation
description: 用埋点数据排查 Android 产品问题（某指标异常升降、事件量突增突降、埋点数据对不上等）。流程：对照统一埋点字典理解事件 -> 在 TestBirdAnalytics(TB) 网页查数锁定问题 -> 若是通用问题或有必现路径，再用 adb 真机/模拟器取证。全程要求有证据，禁止猜测。遇到"这个埋点数据不对/掉了/涨了，帮我查一下"时使用。
---

# 埋点问题排查（TB 查数 + 真机取证）

适用于所有使用同一套埋点规范的产品。各产品功能实现可能不同，但埋点事件名和参数是同一套，见 [references/event-dictionary.md](references/event-dictionary.md)。

## 铁律：证据优先，不许猜

- 每一条结论都必须挂得上证据，证据只有三种来源：
  1. **TB 数据**：写明项目名、事件、指标口径、分组、日期范围、具体数值。
  2. **代码**：写明文件路径和行号，并说明这段代码和哪个埋点对应。
  3. **设备日志**：写明设备、包版本、命令、logcat 原始行（含时间戳）。
- 没有证据的内容只能写成"假设"，并写明用什么能验证它；**不要用"可能/应该/大概率"当结论**。
- 数值要对账：解释一个异常，要能算平。例如"均值被拉高"必须拿异常值除以事件数，对上均值的增量，才算证实。
- 查不到、做不到的步骤要如实写原因（没权限、没设备、页面改版取不到数），不要跳过后假装已验证。

## 工作流

### 第 1 步：把问题翻译成埋点
1. 读 [references/event-dictionary.md](references/event-dictionary.md)，确定问题涉及哪些事件、参数、上报时机。
2. 写下要验证的问题，一句话，并列出会推翻它的数据。例如："<某指标> 自 <日期> 起 <上升/下降>"，并写下哪些数据能证实或推翻它。
3. 不确定某事件在本产品里是怎么触发的，去代码里搜事件名（常量名通常是大写下划线形式），读它的上报位置和前置条件，再往下查。

### 第 2 步：TB 查数，锁定问题
详细操作、账号、脚本见 [references/tb-guide.md](references/tb-guide.md)。要点：

1. 先登录 TB（顺序：浏览器已登录就直接用 → 查本机是否保存过凭据 → 都没有就问用户提供账号密码，或让用户自己在浏览器里登录；密码不进仓库、不进报告，详见 [references/tb-guide.md](references/tb-guide.md) 的"登录"一节），再**切到对的项目，并核对左上角项目名**（切错项目是最常见的错误）。
2. 先看**趋势**：近 7 到 14 天，按天，按 `ad_source_client`（聚合平台）分组。
3. 固定的看数顺序（避免被单个指标骗）：
   1. **总次数**：事件量有没有变（量变了还是率变了）。
   2. **中位数**：时长类指标先看中位数，**不要只看均值**。
   3. **最大值 / 异常值**：均值和中位数背离时，查最大值，排除个别设备异常（如系统时间被改）。
   4. **拆维度**：app 版本、系统版本、国家、设备型号、网络类型、广告位 `ad_pos_id`、场景 `ad_sense`、聚合平台、广告源 `ad_network`。
4. 判定范围：
   - **通用问题**：多个维度切片下都出现，且与时间节点（版本发布、配置下发、SDK 升级）吻合。
   - **局部问题**：集中在某个版本/机型/地区/少数设备。
   - **个别异常**：由极少数事件撑起整个数字（先用最大值和事件数对账）。
5. 找转折点：精确到哪一天，对照发版记录、远程配置变更记录、SDK 版本变更（`git log`、`libs.versions.toml`）。

### 第 3 步：真机验证
**只有以下两种情况才需要真机验证**：问题是通用的，或者你已经找到了必现路径。个别设备异常不用真机复现，用 TB 数据对账即可。

用 [scripts/adb-capture.sh](scripts/adb-capture.sh) 取证，细节见 [references/device-verification.md](references/device-verification.md)：

```bash
scripts/adb-capture.sh -p <包名> [-a <apk>] [-c] [-t 40] [-o <输出目录>]
```

- 默认测**正式环境（prod）**包，除非任务明确要求测试环境。
- 模拟器的广告通常是测试模式，填充/出价不代表线上；要验证填充率类问题必须用真机，并说明环境差异。
- 没有设备就写"因设备缺失未运行"，只交付 TB 和代码证据。

### 第 4 步：交付结论
按 [references/report-template.md](references/report-template.md) 输出。结论先行，随后是证据表。

## 常见陷阱

见 [references/analysis-pitfalls.md](references/analysis-pitfalls.md)，开始分析前先过一遍：均值被异常值污染、率与量混淆、时间戳相减算时长、多聚合 SDK 冲突、emulator 与线上差异等。

## 目录

| 文件 | 内容 |
|---|---|
| `references/event-dictionary.md` | 统一埋点字典（来自《电影打点》表格） |
| `references/tb-guide.md` | TB 地址、登录流程、页面操作、脚本用法 |
| `references/device-verification.md` | adb 取证步骤、日志怎么看 |
| `references/analysis-pitfalls.md` | 经验教训 |
| `references/report-template.md` | 结论模板 |
| `scripts/tb-helpers.js` | TB 页面操作脚本（任何能在页面里执行 JS 的浏览器工具都可用） |
| `scripts/tb-credentials.sh` | 本机凭据查找与保存（仓库之外，不提交） |
| `scripts/adb-capture.sh` | 装包、冷启动、抓 logcat、抽埋点事件 |
