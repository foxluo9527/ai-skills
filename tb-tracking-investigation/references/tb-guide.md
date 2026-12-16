# TB Analytics（TestBirdAnalytics）使用指南

- 登录地址：https://ntba.gte666.com/#/login?redirect=/dashboard/-1
- 事件分析页：https://ntba.gte666.com/#/action-analysis/event-analysis/-1
- 账号密码**不在仓库里**，按下面"登录"一节获取。只用来查数，不要改配置、不要删看板、不要导出用户明细外传。

## 用什么浏览器工具

不同 agent 的浏览器 MCP 不一样，**本 skill 不绑定某一个**。要求只有一条：工具要么能"在页面里执行 JS 并返回结果"，要么至少能"点击、输入、读页面文字"。

| 能力 | 常见工具名 | 用法 |
|---|---|---|
| 执行 JS（首选） | Playwright MCP 的 `browser_evaluate`；Chrome DevTools MCP 的 `evaluate_script`；Cursor 浏览器的 `browser_cdp`(`Runtime.evaluate`，需 `returnByValue` + `awaitPromise`) | 注入 `scripts/tb-helpers.js`，之后调用 `tb.*` |
| 只有点击/输入/快照 | 任意 | 按下面"手动流程"逐步点，每步截图或读快照确认 |
| 都没有 | - | 如实说明"没有可用的浏览器工具，无法查 TB"，不要凭记忆报数 |

没有浏览器工具时，让用户安装其中一个，例如 Playwright MCP 或 Chrome DevTools MCP。

## 登录

按这个顺序，前一步成功就不要做后面的：

**1. 先看浏览器是不是已经登录**
直接打开事件分析页。如果没有被跳转到登录页，说明登录态还在，进入下一节。

**2. 看本机有没有保存过账号密码**
```bash
scripts/tb-credentials.sh status
```
- 输出 `found source=... username=...`：有。需要填表单时再用 `get-username` / `get-password` 取值填入登录页。
- 输出 `none`：没有，进入第 3 步。
- 查找来源只有两处：环境变量 `TB_USERNAME` / `TB_PASSWORD`，或本机文件 `~/.config/tb-tracking-investigation/credentials`（权限 600，在仓库之外）。

**3. 没有保存过，问用户，二选一**
> TB 还没有登录，本机也没有保存过账号密码。你想：
> A. 把账号密码发给我，我来登录（并可选保存到本机，下次不用再输）；
> B. 你自己在浏览器里登录，登录好了告诉我。

- 选 A：用拿到的账号密码填登录页并登录。**再问一次**要不要保存到本机，用户同意才保存：
  ```bash
  TB_USERNAME='<账号>' TB_PASSWORD='<密码>' scripts/tb-credentials.sh save
  ```
  用户不同意就不保存，只用这一次。
- 选 B：停下来等用户确认已登录，再继续；不要自己试密码。

**4. 登录后**进入"行为分析 → 事件分析"。登录页结构变了就用快照找输入框，不要硬编码选择器。

**凭据规则（必须遵守）**
- 不要把密码写进仓库的任何文件、不要提交、不要写进报告或对话输出。
- 取密码只为了填表单；填完不要复述它。
- 登录失败不要反复重试（可能被锁），告诉用户并让用户处理。
- 用户想删除已保存的凭据：`scripts/tb-credentials.sh clear`。

## 注入脚本并查数

把 `scripts/tb-helpers.js` 全文作为一段 JS 在页面里执行一次，返回 `tb helpers ready`。页面刷新后需要重新注入。

```js
await tb.project()                                   // 先核对项目名！
await tb.listProjects()                              // 项目名拼不准时用
await tb.selectProject('<项目名>')
// 切项目后会出现"项目切换中..."，页面会重置。建议切完重新打开事件分析页并重新注入脚本，再用 tb.project() 核对。

await tb.pickEvent('ad_initsuc')                     // 选事件
await tb.setCount('总次数')                           // 总次数 / 触发用户数 / 人均次数
await tb.setProp('ad_init_time', '中位数')            // 总和 / 均值 / 人均值 / 中位数 / 最大值 / 阶段累计总和
await tb.setGroups(['ad_source_client'])             // 分组项，可多个；[] 为清空
const r = await tb.calc()                            // 点计算并返回结构化结果
```

`tb.calc()` 返回：

```json
{
  "groupColumns": ["ad_source_client"],
  "dates": ["<日期1>", "<日期2>"],
  "rows": [
    { "labels": ["<分组值>"], "metric": "<事件 的 指标>", "total": "<阶段总和>", "daily": { "<日期1>": "<数值>" } }
  ]
}
```

### 项目名
项目是下拉框里的一个虚拟列表，名称一般是"前缀_产品名_平台_版本号"这类组合，同一产品可能有 Android、iOS 多个项目。不要靠猜，先 `tb.listProjects()`，用用户给的产品名和平台去匹配；匹配不上就问用户。

### 时间范围
默认"最近 7 天、按天"。要改范围，点页面顶部日期按钮用日期选择器，改完**截图确认**范围正确再读数。脚本不改日期。

### 读数规范（重要）
1. **每次读数前**用 `tb.project()` 核对项目，必要时截图。
2. 结果里的数字带千分位逗号，计算前先去掉。
3. 当天（最后一天）数据不完整，不能和完整日直接比较。
4. 结果表如果有分页，只会读到当前页；行数异常少时，检查页面分页或缩小范围。
5. 表格里 `total`（阶段总和）对"中位数/均值"没有意义，看 `daily`。
6. 每次得出关键数值，把**查询条件**连同数值一起记入报告：项目、事件、指标、分组、日期范围。

## 手动流程（没有 JS 执行能力时）

1. 左侧"分析指标"里，点序号"1"右边的事件名按钮，在"请输入搜索内容"里输入事件名，选中下拉项。
2. 右边的指标框默认"总次数"。要看时长：打开指标框，悬停/点击事件属性（如 `ad_init_time`），再选聚合方式。
3. "分组项"点"添加分组项"，默认是"账户ID"，点它，在搜索框里输入属性名，选中。
4. 点左下"计算"，等待图表和表格出现。
5. 表格被拆成几块：先是数值，再是分组名称。按行号对应。

## 常用查询配方

| 想看什么 | 事件 | 指标 | 分组 |
|---|---|---|---|
| SDK 初始化量有没有变 | `ad_initsuc` | 总次数 | `ad_source_client` |
| SDK 初始化耗时趋势 | `ad_initsuc` | `ad_init_time` 中位数 | `ad_source_client` |
| 时长类指标被异常值污染？ | 对应事件 | 同一属性的最大值（对比中位数、均值） | 先 `ad_source_client`，再按 `app_version` |
| 请求量 | `ad_request` | 总次数 | `ad_source_client` / `ad_pos_id` |
| 填充 | `ad_return_sucess` | 总次数 | `ad_source_client` / `ad_network` |
| 失败原因 | `ad_return_fail` | 总次数 | `reason`（如页面没有该属性，在属性列表里找 reason） |
| 请求耗时 | `ad_return_sucess` | `ad_request_time` 中位数 | `ad_source_client` |
| 展示量与展示机会 | `ad_impression`、`ad_chance` | 总次数 | `ad_pos_id` / `ad_scene` |
| 展示失败原因 | `ad_impression_fail` | 总次数 | `reason` |
| 开屏链路 | `open_ad_request` → `open_ad_request_return` → `open_ad_show` | 总次数 / `en_time` 中位数 | `appearance` |

分组项的属性名在下拉里显示为 `#app_version (app版本)` 这种形式，用英文名关键字搜索即可。

## 脚本失效时
TB 前端改版后选择器可能失效。处理顺序：
1. `tb.dump()` 或快照看当前页面状态。
2. 用你的浏览器工具手动点完这一步，其余步骤继续用脚本。
3. 并把失效现象告诉用户，不要硬凑数据。
