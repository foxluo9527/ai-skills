# tb-tracking-investigation

用 TB（TestBirdAnalytics）查埋点锁定问题，再用 adb 真机取证的排查方法。内容是通用的 agent skill（`SKILL.md` + 参考文档 + 脚本），不绑定某个 AI 工具。

## 前置条件
- 开发机有 `adb`，设备或模拟器可连接（做真机验证时需要）。
- agent 能用浏览器工具访问 TB：要么能在页面里执行 JS（Playwright MCP、Chrome DevTools MCP、Cursor 内置浏览器等），要么能点击、输入、读页面。
- 能读到被排查产品的代码仓库。

## 安装
把整个 `tb-tracking-investigation/` 目录放到你所用 agent 的 skills 目录，目录名保持不变（里面 `SKILL.md` 用相对路径引用 `references/` 和 `scripts/`）。

| agent | 放哪里 | 备注 |
|---|---|---|
| Claude Code | 项目内 `.claude/skills/tb-tracking-investigation/`，或全局 `~/.claude/skills/tb-tracking-investigation/` | 标准 skill 目录 |
| Cursor | 项目内 `.cursor/skills/tb-tracking-investigation/`，或 `~/.cursor/skills/` | 标准 skill 目录 |
| Codex | `~/.codex/skills/tb-tracking-investigation/` | 若你的版本不识别 skill，用下面的"通用兜底" |
| Trae / WorkBuddy 等 | 以各自文档的 skill/规则目录为准 | 不识别 skill 时用下面的"通用兜底" |

> 以上路径里，Claude Code 和 Cursor 的是该工具的约定；Codex、Trae、WorkBuddy 的目录随版本变化，请以你本机工具的文档为准。

### 通用兜底（任何 agent 都可用）
不管工具是否识别 skill，都可以把目录放进仓库（比如 `skills/tb-tracking-investigation/`），然后在对话里这样说：

> 先完整阅读 `skills/tb-tracking-investigation/SKILL.md`，严格按其中的流程和铁律排查：<问题描述>。

也可以把这句话写进项目的 agent 规则文件（`CLAUDE.md` / `AGENTS.md` / Trae 项目规则等），让 agent 遇到埋点问题时自动去读。

## 使用示例
- "某个时长类埋点最近突然变大，查一下原因。"
- "某个展示率/填充率从某天开始下降，用埋点定位。"
- "A 聚合平台的返回成功数比 B 少很多，查是哪一层。"

## 维护
- 埋点字典来自《电影打点》表格，字典有变化时更新 `references/event-dictionary.md`。
- TB 页面改版导致 `scripts/tb-helpers.js` 失效时，修脚本，不要在 `SKILL.md` 里写具体点击坐标。
- 仓库里没有账号密码。第一次用时 agent 会先查本机有没有保存过；没有就问你，你可以把账号密码给它（并选择是否保存到本机 `~/.config/tb-tracking-investigation/credentials`），或者自己在浏览器里登录。账号密码向 skill 维护人索取。
