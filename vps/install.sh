#!/usr/bin/env bash
# Свой мессенджер: Matrix Synapse + Element Web + Element Call (LiveKit)
# Клиенты: Element X (Android / iPhone), браузер.
# Запуск: sudo bash install.sh
set -euo pipefail

cd "$(dirname "$0")"

if [ -f .env ]; then
  echo "Уже установлено (.env существует). Для переустановки удалите папку data/ и .env"
  exit 1
fi

command -v docker >/dev/null || { echo "Нужен Docker: curl -fsSL https://get.docker.com | sh"; exit 1; }
docker compose version >/dev/null || { echo "Нужен docker compose plugin"; exit 1; }
command -v openssl >/dev/null || { echo "Нужен openssl"; exit 1; }

read -rp "Ваш домен (например example.ru): " DOMAIN
[ -n "$DOMAIN" ] || { echo "Домен обязателен"; exit 1; }
CHAT="chat.${DOMAIN}"
RTC="rtc.${DOMAIN}"

DEF_IP=$(hostname -I 2>/dev/null | awk '{print $1}')
read -rp "Публичный IP сервера [${DEF_IP}]: " SERVER_IP
SERVER_IP=${SERVER_IP:-$DEF_IP}

read -rp "E-mail для сертификатов Let's Encrypt: " ACME_EMAIL

rnd() { openssl rand -hex "$1"; }
PG_PASS=$(rnd 24)
LK_KEY="lk$(rnd 8)"
LK_SECRET=$(rnd 32)

cat > .env <<EOF
DOMAIN=${DOMAIN}
CHAT=${CHAT}
RTC=${RTC}
SERVER_IP=${SERVER_IP}
ACME_EMAIL=${ACME_EMAIL}
PG_PASS=${PG_PASS}
LK_KEY=${LK_KEY}
LK_SECRET=${LK_SECRET}
EOF
chmod 600 .env

mkdir -p data/synapse data/postgres data/caddy config

# ---------- Synapse: ключи подписи и лог-конфиг ----------
docker run --rm -v "$PWD/data/synapse:/data" \
  -e SYNAPSE_SERVER_NAME="$CHAT" -e SYNAPSE_REPORT_STATS=no \
  matrixdotorg/synapse:latest generate

# Свой homeserver.yaml (перезаписываем сгенерированный)
cat > data/synapse/homeserver.yaml <<EOF
server_name: "${CHAT}"
public_baseurl: "https://${CHAT}/"
pid_file: /data/homeserver.pid
listeners:
  - port: 8008
    tls: false
    type: http
    x_forwarded: true
    bind_addresses: ['0.0.0.0']
    resources:
      - names: [client, federation]
        compress: false
database:
  name: psycopg2
  args:
    user: synapse
    password: "${PG_PASS}"
    dbname: synapse
    host: postgres
    cp_min: 5
    cp_max: 10
log_config: "/data/${CHAT}.log.config"
media_store_path: /data/media_store
signing_key_path: "/data/${CHAT}.signing.key"
registration_shared_secret: "$(rnd 32)"
macaroon_secret_key: "$(rnd 32)"
form_secret: "$(rnd 32)"

# --- приватность: закрытый сервер ---
report_stats: false
enable_registration: false          # пользователей создаёт только админ
federation_domain_whitelist: []     # никакой связи с чужими серверами
trusted_key_servers: []             # не ходим на matrix.org
suppress_key_server_warning: true
allow_public_rooms_over_federation: false
allow_public_rooms_without_auth: false
url_preview_enabled: false          # сервер не лазит по ссылкам из чатов
encryption_enabled_by_default_for_room_type: all   # E2EE во всех комнатах
require_auth_for_profile_requests: true
limit_profile_requests_to_users_who_share_rooms: true

max_upload_size: 200M

# --- нужно для Element X и Element Call ---
experimental_features:
  msc3266_enabled: true
  msc4222_enabled: true
max_event_delay_duration: 24h
rc_message:
  per_second: 0.5
  burst_count: 30
rc_delayed_event_mgmt:
  per_second: 1
  burst_count: 20
EOF

# Права для пользователя synapse внутри контейнера (uid 991)
chown -R 991:991 data/synapse

# ---------- LiveKit (видео/аудио звонки) ----------
cat > config/livekit.yaml <<EOF
port: 7880
bind_addresses: ["0.0.0.0"]
rtc:
  tcp_port: 7881
  port_range_start: 50100
  port_range_end: 50200
  use_external_ip: false
  node_ip: ${SERVER_IP}
room:
  auto_create: false
keys:
  ${LK_KEY}: ${LK_SECRET}
logging:
  level: info
EOF

# ---------- Element Web ----------
cat > config/element.json <<EOF
{
  "default_server_config": {
    "m.homeserver": { "base_url": "https://${CHAT}", "server_name": "${CHAT}" }
  },
  "disable_custom_urls": true,
  "disable_guests": true,
  "disable_3pid_login": true,
  "brand": "Мессенджер",
  "default_country_code": "RU",
  "integrations_ui_url": "",
  "integrations_rest_url": "",
  "integrations_widgets_urls": [],
  "show_labs_settings": false,
  "setting_defaults": {
    "language": "ru",
    "UIFeature.registration": false,
    "UIFeature.passwordReset": false,
    "UIFeature.thirdPartyId": false,
    "UIFeature.identityServer": false,
    "UIFeature.urlPreviews": false
  },
  "features": {
    "feature_group_calls": true,
    "feature_video_rooms": true,
    "feature_element_call_video_rooms": true
  },
  "element_call": { "use_exclusively": true }
}
EOF

# ---------- Caddy (HTTPS, автосертификаты) ----------
cat > config/Caddyfile <<EOF
{
  email ${ACME_EMAIL}
}

${CHAT} {
  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
    X-Content-Type-Options nosniff
    Referrer-Policy no-referrer
    -Server
  }

  handle /.well-known/matrix/client {
    header Content-Type application/json
    header Access-Control-Allow-Origin *
    respond \`{"m.homeserver":{"base_url":"https://${CHAT}"},"org.matrix.msc4143.rtc_foci":[{"type":"livekit","livekit_service_url":"https://${RTC}/livekit/jwt"}]}\`
  }
  handle /.well-known/matrix/server {
    header Content-Type application/json
    respond \`{"m.server":"${CHAT}:443"}\`
  }

  # Админка Synapse наружу не отдаём
  handle /_synapse/admin* {
    respond 404
  }
  handle /_matrix/* {
    reverse_proxy synapse:8008
  }
  handle /_synapse/* {
    reverse_proxy synapse:8008
  }
  handle {
    reverse_proxy element:80
  }
}

${RTC} {
  handle_path /livekit/jwt/* {
    reverse_proxy lk-jwt:8080
  }
  handle_path /livekit/sfu/* {
    reverse_proxy livekit:7880
  }
  handle {
    respond 404
  }
}
EOF

echo "Запускаю контейнеры..."
docker compose up -d

echo "Жду запуска Synapse..."
for i in $(seq 1 60); do
  if docker compose exec -T synapse curl -fs http://localhost:8008/health >/dev/null 2>&1; then break; fi
  sleep 3
done

echo
echo "Создаём администратора."
bash ./add-user.sh --admin

cat <<EOF

=========================================================
 Готово!
 Веб-версия:      https://${CHAT}
 Адрес сервера в Element X:  ${CHAT}
 Новые пользователи:  bash add-user.sh
=========================================================
EOF
