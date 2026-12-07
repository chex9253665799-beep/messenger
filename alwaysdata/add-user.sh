#!/usr/bin/env bash
# Создать пользователя: bash add-user.sh
set -euo pipefail
DOMAIN="$(whoami).alwaysdata.net"
read -rp "Логин (латиницей): " U
read -rsp "Пароль (от 12 символов): " P; echo
[ ${#P} -ge 12 ] || { echo "Короткий пароль"; exit 1; }

# Пароль идёт через переменную окружения, а не аргументом командной строки
MX_API="https://$DOMAIN/_matrix/client/v3/register" MX_USER="$U" MX_PASS="$P" \
MX_TOKEN="$(cat "$HOME/tuwunel/secret")" python3 -c '
import os, json, urllib.request, urllib.error
api = os.environ["MX_API"]
def post(body):
    req = urllib.request.Request(api, json.dumps(body).encode(), {"Content-Type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode() or "{}")
s = post({}).get("session")
r = post({"username": os.environ["MX_USER"], "password": os.environ["MX_PASS"], "inhibit_login": True,
          "auth": {"type": "m.login.registration_token", "token": os.environ["MX_TOKEN"], "session": s}})
print("Создан:", r["user_id"]) if "user_id" in r else print("Ошибка:", r)
'
