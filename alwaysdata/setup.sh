#!/usr/bin/env bash
# Пробный Matrix-сервер (tuwunel) на alwaysdata. Запускать по SSH: bash setup.sh
set -euo pipefail
ACC="$(whoami)"
DOMAIN="${ACC}.alwaysdata.net"
DIR="$HOME/tuwunel"
mkdir -p "$DIR/bin" "$DIR/db" "$DIR/tmp"
cd "$DIR"

echo "Скачиваю последнюю версию tuwunel..."
URL=$(curl -fsSL https://api.github.com/repos/matrix-construct/tuwunel/releases/latest \
  | grep -o '"browser_download_url": *"[^"]*x86_64-v1-linux-gnu-tuwunel\.deb"' \
  | head -1 | sed 's/.*"\(https[^"]*\)"/\1/')
[ -n "$URL" ] || { echo "Не нашёл пакет в релизах"; exit 1; }
curl -fL -o tmp/t.deb "$URL"

cd tmp
if command -v dpkg-deb >/dev/null; then
  dpkg-deb -x t.deb x
else
  ar x t.deb && mkdir -p x && tar -xf data.tar.* -C x
fi
BIN=$(find x -type f -name tuwunel -perm -u+x | head -1)
cp "$BIN" "$DIR/bin/tuwunel"; chmod 700 "$DIR/bin/tuwunel"
cd "$DIR"; rm -rf tmp

# Секрет для регистрации (знает только админ)
[ -f secret ] || openssl rand -hex 24 > secret
chmod 600 secret

cat > run.sh <<RUN
#!/usr/bin/env bash
# Запускается alwaysdata как «Программа пользователя». IP и PORT даёт хостинг.
cd "$DIR"
cat > tuwunel.toml <<CFG
[global]
server_name = "$DOMAIN"
database_path = "$DIR/db"
address = "\${IP:-::}"
port = \${PORT:-8100}
allow_registration = true
registration_token = "\$(cat $DIR/secret)"
allow_federation = false
trusted_servers = []
allow_public_room_directory_over_federation = false
new_user_displayname_suffix = ""

[global.well_known]
client = "https://$DOMAIN"
CFG
chmod 600 tuwunel.toml
exec "$DIR/bin/tuwunel" -c "$DIR/tuwunel.toml"
RUN
chmod 700 run.sh

curl -fsSL https://raw.githubusercontent.com/chex9253665799-beep/messenger/main/alwaysdata/add-user.sh -o "$DIR/add-user.sh" && chmod 700 "$DIR/add-user.sh"

echo
echo "Готово. Команда для сайта alwaysdata:  $DIR/run.sh"
echo "Имя сервера: $DOMAIN"
echo "Новый пользователь: bash ~/tuwunel/add-user.sh"
