# 统一埋点字典

来源：《电影打点》表格（sheet：广告打点 / 广告打点补充版 / 10.20最新 / 待补充）。**以"10.20最新"为准**，旧 sheet 仅作补充。各产品实现不同，但事件名和参数是同一套。字典与具体产品代码不一致时，以代码实际行为为准，并在结论里指出差异。

通道说明：事件一般同时上报 Firebase 和 TBA（TB 查的是 TBA 数据）。部分价值事件还会上报 Adjust/AF。

## 通用参数

| 参数 | 含义 |
|---|---|
| `ad_source_client` | 广告聚合平台：`admob` / `max` / `topon` / `cloudx` |
| `ad_network` | 广告源（pangle、mintegral、vungle 等） |
| `ad_format` | `open` 开屏、`int` 插屏、`rwd` 激励、`ban` banner、`fullnat` 全屏原生、`halfnat` 半屏原生、`minnat` 小幅原生（旧表也写作 `interstitial`/`reward`/`native`） |
| `ad_code_id` | 广告单元 ID |
| `ad_pos_id` | 广告位：`xxx_launch_first` 首次开屏、`xxx_launch` 开屏、`xxx_int_main` 应用内 1、`xxx_int_maintwo` 应用内 2、`xxx_nat_pauseone` / `xxx_nat_pausetwo` 暂停原生、`xxx_nat_pushpause` 主动暂停原生 |
| `ad_scene`（旧表 `ad_sense`） | 场景：`xxx_launch_first` 首次冷启动、`xxx_launch_cold` 非首次冷启动、`xxx_launch_hot` 热启动、`xxx_launch_noti` 通知触发开屏、`xxx_int_playfm` 播放电影、`xxx_int_verplay` 竖屏播放每 10*n 分钟、`xxx_int_return` 点返回、`xxx_int_search` 搜索、`xxx_int_tab` 切 tab，另有 `_two` 后缀的原生 2 |

注意：`xxx` 是各产品的前缀，不同产品不同。

## 启动与初始化

| 事件 | 参数 | 上报时机 / 备注 |
|---|---|---|
| `sdk_init` | `ad_source_client`, `en_time` | 广告 SDK 发起初始化。`en_time`：从启动到开始初始化的时长（ms） |
| `sdk_init_suc` / `ad_initsuc` | `ad_source_client`, `ad_init_time` | 初始化成功。`ad_init_time` = 成功时间点 − 开始初始化时间点（ms）。**注意：很多产品里这个值是用墙上时钟相减，会被用户改系统时间污染** |
| `sdk_init_fail` | `ad_source_client`, `error_message` | 初始化失败，带错误信息 |
| `firebase_get` | `result`, `get_time`, `error_message` | 远程配置获取。成功 `result=1`，`get_time` 为从冷启动起的耗时（ms）；失败 `0` 并带原因 |
| `refer_req` / `refer_suc` | `refer_user` | 归因 referrer 请求/成功。`refer_user`：0 未命中、1 命中 |
| `session` | `appearance`, `en_time` | `appearance`：`first_cold` / `cold` / `hot`；`en_time` 距上次 session 间隔（s），首次为 0 |
| `ump_form_request` | `result` | UMP 请求：`success` / `no_form` / `error` |
| `ump_form_load` | `result` | UMP 加载成功 |
| `consent_flow_trigger` | - | 进入隐私协议流程（命中欧盟用户） |
| `consent_ui_show` | - | 展示隐私协议弹窗 |
| `consent_status_update` | `result`, `purpose_ads` | 用户完成协议：`granted` / `denied` / `partial` / `unknown` |

## 开屏链路（进首页前）

| 事件 | 参数 | 说明 |
|---|---|---|
| `open_ad_request` | `en_time`(s, 两位小数), `appearance` | 从用户打开 app 计时，到开始发起开屏请求。`first` 首次、`cold` 非首次冷启动。只与用户启动 app 行为挂钩，关闭上一个开屏后再请求不计 |
| `open_ad_request_return` | `en_time`, `result`(`succ`/`fail`), `appearance`, `ad_network` | 从打开 app 计时，到请求有结果（无论成败）。`succ` 仅表示拿到广告，不代表展示 |
| `open_ad_show` | `en_time`, `appearance`(`first`/`cold`/`hot`), `type`, `ad_network` | 从打开 app 到开屏成功展示 |
| `open_ad_click` | `appearance`, `kid`(`ad_click`/`close`), `ad_network` | 开屏点击/关闭 |

## 广告请求与返回

| 事件 | 参数 | 说明 |
|---|---|---|
| `ad_request` | `ad_pos_id`, `ad_source_client`, `ad_code_id`, `ad_format` | 广告位及每个广告单元开始请求时都报（每个层级一次） |
| `ad_request_total` | `ad_pos_id` | 按广告位聚合，同一次请求时机只报一次（区别于逐层级的 `ad_request`） |
| `ad_return_sucess`（注意拼写） | `ad_pos_id`, `ad_source_client`, `ad_network`, `ad_code_id`, `ad_format`, `ad_request_time`(ms), `bid_price` | 请求成功返回。`bid_price` 需换算成 ecpm |
| `ad_return_succ_total` | 同上 | 按广告位聚合，多个层级都成功时只报第一个成功结果 |
| `ad_return_fail` | `ad_pos_id`, `ad_source_client`, `ad_code_id`, `ad_format`, `ad_request_time`, `reason` | 请求失败，`reason` 为平台错误码/信息。非平台填充失败的原因不需要上报 |
| `ad_inventory_check` | `ad_pos_id`, `check_trigger`, `inventory_status` | 库存检查。`check_trigger`：`hot_start` / `chance` / `ad_close` / `failure_retry` / `price_comp`；`inventory_status`：`expired` / `valid` / `empty` |

## 比价

| 事件 | 参数 | 说明 |
|---|---|---|
| `bid_start` | `ad_source_client`, `ad_pos_id`, `bid_price`, `ad_code_id`, `ad_format` | 两个库存都有且未过期时开始比价，**每个库存各报一次（共 2 次）** |
| `bid_over` | 同上 | 比价结束，上传竞胜库存 |

## 展示与价值

| 事件 | 参数 | 说明 |
|---|---|---|
| `ad_chance`（核心） | `ad_pos_id`, `ad_scene` | 理论展示机会，**只与产品行为和冷却时间有关，与广告状态无关**。`ad_chance = ad_impression + ad_impression_fail` 次数 |
| `ad_ready_show` | `ad_format`, `ad_pos_id`, `ad_code_id`, `ad_scene` | 对应代码里调用 show 的步骤 |
| `ad_full_native_show` | 同上 | 全屏原生页面被调起，但不确定素材是否返回 |
| `ad_impression`（核心） | `ad_pos_id`, `ad_source_client`, `ad_network`, `ad_scene`, `ad_code_id`, `ad_format`, `ad_pre_ecpm`, `ad_bid_type` | 展示成功。`ad_bid_type`：0 未比价、1 经过比价。admob 与 max 的 `ad_pre_ecpm` 小数位数不同 |
| `ad_impression_fail` | 同上 + `reason` | 展示失败。reason 取值见下表 |
| `ad_click` / `ad_close` | `ad_pos_id`, `ad_source_client`, `ad_network`, `ad_scene`, `ad_code_id`, `ad_format` | 点击/关闭 |
| `ad_impression_Revenue` | 同上 + `currency`, `value` | `ad_pre_ecpm / 10^6`，每次都报（TBA、Firebase、Adjust/AF） |
| `ad_revenue_001` | 同上 | 同上，但结果大于 0.01 才报 |
| `ad_check_expired` | `ad_format`, `ad_pos_id`, `ad_code_id` | 展示前检查库存，有缓存过期则手动移除 |
| `ad_stop_expired` | 同上 | 杀应用时手动让所有缓存过期 |

### `ad_impression_fail.reason` 取值

| reason | 含义 |
|---|---|
| `ad_nocache` / `NoCache` | 无广告库存 |
| `nonetwork` | 无网络 |
| `impfail` | 展示失败（可能死机、卡顿、崩溃等） |
| `uninitialized` | 未初始化广告 SDK |
| `notPrepared` | `isReady` 为 false |
| `Showlimit` / `Clicklimit` | 达到展示/点击上限 |
| `Showing` | 已有广告正在展示 |
| `Background` | 退到后台（后台点播控不展示） |
| `NotConfig` | 没拿到广告配置 |
| `hadEnterHome` | 已进入首页（主要是冷启动开屏） |
| `IsUserA` | 判断为 A 包 |
| 7s 超时规则 | 7s 内没请求完：报进入首页；7s 内请求完但 nofill：报无缓存 |

## 常用换算与口径

- 填充率（按层级）= `ad_return_sucess` / `ad_request`；按广告位 = `ad_return_succ_total` / `ad_request_total`。
- 展示率 = `ad_impression` / `ad_chance`。
- `ad_chance` 不受广告状态影响，所以 `ad_chance` 变化 = 产品行为或冷却变化；`ad_impression` / `ad_chance` 变化 = 广告侧变化。
- 时长类指标（`ad_init_time`、`ad_request_time`、`en_time`）单位多为 ms，`open_ad_*` 的 `en_time` 是 s。看时长用中位数。
