#!/usr/bin/env bash
# TB 登录凭据的本机持久化。凭据只存在本机、仓库之外，绝不提交。
#
# 查找顺序：
#   1) 环境变量 TB_USERNAME / TB_PASSWORD
#   2) 本机文件 ${TB_CRED_FILE:-~/.config/tb-tracking-investigation/credentials}（权限 600）
#
# 用法：
#   tb-credentials.sh status            # 只说明有没有、来源和用户名，不输出密码
#   tb-credentials.sh get-username
#   tb-credentials.sh get-password      # 仅在需要填登录表单时调用，输出不要复述到对话或报告里
#   TB_USERNAME=xx TB_PASSWORD=yy tb-credentials.sh save    # 用户同意后保存到本机文件
#   tb-credentials.sh clear             # 删除本机文件
#
# Windows 没有 bash 时：用 Git Bash / WSL，或自己设置环境变量 TB_USERNAME / TB_PASSWORD。
set -u

FILE="${TB_CRED_FILE:-$HOME/.config/tb-tracking-investigation/credentials}"

load_file() {
  [ -f "$FILE" ] || return 1
  FILE_USER=$(sed -n 's/^TB_USERNAME=//p' "$FILE" | head -1)
  FILE_PASS=$(sed -n 's/^TB_PASSWORD=//p' "$FILE" | head -1)
  [ -n "$FILE_USER" ] && [ -n "$FILE_PASS" ]
}

resolve() {
  if [ -n "${TB_USERNAME:-}" ] && [ -n "${TB_PASSWORD:-}" ]; then
    SRC="env"; USER_V="$TB_USERNAME"; PASS_V="$TB_PASSWORD"; return 0
  fi
  if load_file; then
    SRC="file:$FILE"; USER_V="$FILE_USER"; PASS_V="$FILE_PASS"; return 0
  fi
  return 1
}

cmd="${1:-status}"
case "$cmd" in
  status)
    if resolve; then echo "found source=$SRC username=$USER_V"; else echo "none"; exit 1; fi ;;
  get-username)
    resolve || { echo "none" >&2; exit 1; }; printf '%s' "$USER_V" ;;
  get-password)
    resolve || { echo "none" >&2; exit 1; }; printf '%s' "$PASS_V" ;;
  save)
    if [ -z "${TB_USERNAME:-}" ] || [ -z "${TB_PASSWORD:-}" ]; then
      echo "save 需要通过环境变量传入 TB_USERNAME 和 TB_PASSWORD" >&2; exit 2
    fi
    mkdir -p "$(dirname "$FILE")"; chmod 700 "$(dirname "$FILE")" 2>/dev/null || true
    umask 077
    printf 'TB_USERNAME=%s\nTB_PASSWORD=%s\n' "$TB_USERNAME" "$TB_PASSWORD" > "$FILE"
    chmod 600 "$FILE"
    echo "saved to $FILE (仓库之外，权限 600)" ;;
  clear)
    rm -f "$FILE" && echo "removed $FILE" ;;
  *)
    echo "unknown command: $cmd" >&2; exit 2 ;;
esac
