#!/usr/bin/env bash
# 真机/模拟器埋点取证：装包 -> 冷启动 -> 抓 logcat -> 抽出埋点事件时间线。
#
# 用法：
#   adb-capture.sh -p <包名> [-a <apk路径>] [-s <设备序列号>] [-t <抓取秒数,默认40>] [-o <输出目录>] [-c] [-e <额外grep正则>]
#     -a  传了就先 adb install -r（需要降级安装时自己先卸载）
#     -c  先 pm clear，模拟"首次冷启动"（会清掉登录态/本地缓存/远程配置缓存）
#     -e  额外要抽出来的日志关键词（正则），比如某个 adapter 名、某个错误码
#
# 输出目录里：
#   logcat_full.txt   完整 logcat（证据原件，结论里引用行号/时间戳都以它为准）
#   events.txt        只含埋点事件名的行（按时间顺序）
#   summary.txt       事件次数统计 + crash/ANR 检查 + 启动耗时
#
# Windows 没有 bash 时：用 Git Bash / WSL 运行，或把脚本里的 adb 命令逐条手动执行，原理一样。
set -u

PKG="" ; APK="" ; SERIAL="" ; SECS=40 ; OUT="" ; CLEAR=0 ; EXTRA=""
while getopts "p:a:s:t:o:e:c" opt; do
  case "$opt" in
    p) PKG="$OPTARG" ;;
    a) APK="$OPTARG" ;;
    s) SERIAL="$OPTARG" ;;
    t) SECS="$OPTARG" ;;
    o) OUT="$OPTARG" ;;
    e) EXTRA="$OPTARG" ;;
    c) CLEAR=1 ;;
    *) echo "bad option"; exit 2 ;;
  esac
done
[ -z "$PKG" ] && { echo "必须用 -p 指定包名"; exit 2; }

ADB=(adb)
[ -n "$SERIAL" ] && ADB=(adb -s "$SERIAL")

if ! command -v adb >/dev/null 2>&1; then echo "找不到 adb，请先安装 Android platform-tools"; exit 3; fi
DEVICES=$("${ADB[@]}" devices | awk 'NR>1 && $2=="device"{print $1}')
if [ -z "$DEVICES" ]; then echo "没有在线设备（adb devices 为空）。无法做真机验证，这一步必须在结论里写明：因设备缺失未运行。"; exit 4; fi
if [ -z "$SERIAL" ] && [ "$(echo "$DEVICES" | wc -l | tr -d ' ')" -gt 1 ]; then
  echo "检测到多台设备，请用 -s 指定序列号："; echo "$DEVICES"; exit 5
fi

STAMP=$(date +%Y%m%d_%H%M%S)
[ -z "$OUT" ] && OUT="./adb_capture_${PKG}_${STAMP}"
mkdir -p "$OUT"

{
  echo "== device =="
  "${ADB[@]}" shell getprop ro.product.model
  "${ADB[@]}" shell getprop ro.build.version.release
  echo "== time =="
  echo "host: $(date '+%F %T')"
  echo "device: $("${ADB[@]}" shell date '+%F %T' | tr -d '\r')"
} > "$OUT/env.txt"

if [ -n "$APK" ]; then
  echo "[1/4] 安装 $APK"
  "${ADB[@]}" install -r "$APK" || { echo "安装失败"; exit 6; }
fi
VERSION=$("${ADB[@]}" shell dumpsys package "$PKG" | awk -F= '/versionName=/{print $2; exit}' | tr -d '\r')
[ -z "$VERSION" ] && { echo "设备上没有安装 $PKG"; exit 7; }
echo "app versionName=$VERSION" >> "$OUT/env.txt"

echo "[2/4] 准备冷启动 (clear=$CLEAR)"
"${ADB[@]}" shell am force-stop "$PKG"
[ "$CLEAR" = "1" ] && "${ADB[@]}" shell pm clear "$PKG" >/dev/null
"${ADB[@]}" logcat -c

COMPONENT=$("${ADB[@]}" shell cmd package resolve-activity --brief -c android.intent.category.LAUNCHER "$PKG" | tr -d '\r' | tail -1)
echo "[3/4] 启动 ${COMPONENT}，等待 ${SECS}s"
"${ADB[@]}" shell am start -W -n "$COMPONENT" > "$OUT/start.txt" 2>&1
sleep "$SECS"

echo "[4/4] 导出 logcat"
"${ADB[@]}" logcat -d -v threadtime > "$OUT/logcat_full.txt"

EVENTS='ad_initsuc|ad_request|ad_return_sucess|ad_return_fail|ad_chance|ad_impression|ad_impression_fail|ad_click|ad_close|ad_impression_revenue|ad_revenue_001|ad_request_total|ad_return_succ_total|ad_ready_show|ad_full_native_show|ad_check_expired|ad_stop_expired|ad_inventory_check|bid_start|bid_over|open_ad_request|open_ad_request_return|open_ad_show|open_ad_click|sdk_init|sdk_init_suc|sdk_init_fail|firebase_get|refer_req|refer_suc|ump_form_request|ump_form_load|consent_flow_trigger|consent_ui_show|consent_status_update'
PATTERN="(^|[^A-Za-z0-9_])(${EVENTS})([^A-Za-z0-9_]|$)"
[ -n "$EXTRA" ] && PATTERN="${PATTERN}|${EXTRA}"
grep -E "$PATTERN" "$OUT/logcat_full.txt" > "$OUT/events.txt" || true

{
  echo "== app =="; echo "package=$PKG versionName=$VERSION"
  echo "== start =="; cat "$OUT/start.txt"
  echo "== 事件次数 =="
  for e in $(echo "$EVENTS" | tr '|' ' '); do
    n=$(grep -cE "(^|[^A-Za-z0-9_])${e}([^A-Za-z0-9_]|$)" "$OUT/events.txt" || true)
    [ "$n" != "0" ] && echo "$n  $e"
  done | sort -rn
  echo "== crash / ANR =="
  grep -E "FATAL EXCEPTION|ANR in ${PKG}" "$OUT/logcat_full.txt" | head -5 || true
} > "$OUT/summary.txt"

echo
cat "$OUT/summary.txt"
echo
echo "证据文件：$OUT/logcat_full.txt  $OUT/events.txt  $OUT/summary.txt  $OUT/env.txt"
