# 真机 / 模拟器取证

目的：把 TB 上看到的现象在设备上复现并留下原始证据。**不是为了"看起来跑过"，而是为了拿到可以直接引用的日志行。**

## 什么时候做
- 做：问题是通用的（多个维度都有），或已经找到必现路径（某个版本、某个入口、某个配置）。
- 不做：只由个别设备撑起来的异常（先用 TB 数据对账）；没有设备（写明"因设备缺失未运行"）。

## 环境
- 需要 `adb`（Android platform-tools），设备已开启 USB 调试，`adb devices` 状态为 `device`。
- 默认装**正式环境（prod）**包；只有任务明确要求时才装 staging。包路径各产品不同，先看 `app/build/outputs/apk/` 或问用户。
- 设备类型会影响结论：
  - **真机**：广告填充、出价、初始化耗时都有参考价值。
  - **模拟器**：多数广告 SDK 处于测试模式，且常常没有 Google Play 服务，填充和耗时**不能代表线上**，只能验证埋点是否上报、逻辑是否走到。必须在报告里写明。

## 一键取证

```bash
skills/tb-tracking-investigation/scripts/adb-capture.sh -p <包名> [-a <apk路径>] [-c] [-t 40] [-s <序列号>] [-e '<额外关键词正则>']
```

- `-c`：先清除应用数据，模拟首次冷启动（首次冷启动与非首次的广告行为往往不同，如本地没有缓存的远程配置或 SDK 配置）。
- `-t`：启动后等待的秒数。要覆盖产品里最长的等待窗口（如开屏等待时间），一般至少取它的两倍。
- `-e`：额外关键词，比如某个 adapter 名、某个错误码。
- 输出目录里有 `logcat_full.txt`（原件）、`events.txt`（埋点事件行）、`summary.txt`（事件次数、crash/ANR 检查、启动耗时）、`env.txt`（设备与版本）。

Windows 没有 bash：用 Git Bash 或 WSL，或把脚本里的 `adb` 命令逐条手动执行。

## 常用手动命令

```bash
adb devices
adb install -r app.apk
adb shell am force-stop <pkg>
adb shell pm clear <pkg>                       # 首次冷启动
adb logcat -c
adb shell am start -W -n <pkg>/<Activity>       # 看 TotalTime
adb logcat -d -v threadtime > logcat_full.txt
adb shell dumpsys package <pkg> | grep versionName
adb shell pidof <pkg>                          # 进程是否还在
```

## 在日志里找什么

埋点事件在多数产品里会打一行日志，里面含事件名和参数，日志标签因产品而异。不知道标签时，直接用事件名在 `logcat_full.txt` 里搜；也可以去代码里找埋点的统一上报入口，看它打的日志格式。

常见线索：
- 相关 SDK 自己的日志（按问题涉及的 SDK 搜关键字）。
- 超时与错误：`Timeout`、`NETWORK_ERROR`、`NO_FILL`、`NoClassDefFoundError`、`FATAL EXCEPTION`、`ANR`。
- 初始化类问题：搜 `init`、`initialized`、`ready`，对比各 SDK 的耗时与状态。

## 取证的写法

引用日志时必须带：设备、包版本、时间戳、原始行。格式：

```text
设备：<型号 / Android 版本 / 真机或模拟器>；包：<prod|staging> <versionName>
<logcat 原始行，含时间戳>
```

## 做对照实验
想证明"X 是原因"，不要只读代码，做**控制变量实验**：只改 X 一个因素，其余不变，前后各跑一次，比较同一指标（如排除某个依赖或关掉某个开关，看目标指标有没有变化）。实验完成后把临时改动**还原**，并在报告里写明做过什么、改回了什么。

## 验证结束后
- 把输出目录路径写进报告，不要只贴摘要。
- 不要把设备日志里的用户标识（GAID、android_id）原样发到外部渠道。
