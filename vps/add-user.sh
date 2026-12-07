#!/usr/bin/env bash
# Создать пользователя: bash add-user.sh        (обычный)
#                       bash add-user.sh --admin (администратор)
set -euo pipefail
cd "$(dirname "$0")"

FLAG="--no-admin"
[ "${1:-}" = "--admin" ] && FLAG="--admin"

read -rp "Логин (латиницей, например ivan): " U

# Пароль спросит сама утилита (не попадает в историю и список процессов)
docker compose exec synapse register_new_matrix_user \
  -c /data/homeserver.yaml -u "$U" $FLAG http://localhost:8008

# shellcheck disable=SC1091
source .env
echo "Создан: @${U}:${CHAT}  — вход в Element X: сервер ${CHAT}, логин ${U}"
