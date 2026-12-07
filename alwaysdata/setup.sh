#!/usr/bin/env bash
# Пробный Matrix-сервер (tuwunel) на alwaysdata. Запускать по SSH: bash setup.sh
set -euo pipefail
ACC="$(whoami)"
DOMAIN="${ACC}.alwaysdata.net"
DIR="$HOME/tuwunel"
rm -rf "$DIR/tmp"; mkdir -p "$DIR/bin" "$DIR/db" "$DIR/tmp"
cd "$DIR"

echo "Скачиваю последнюю версию tuwunel (сборка со своей glibc)..."
# Обычный бинарник требует glibc 2.38+, на хостинге старее.
# Берём docker-сборку: в ней сервер вместе со своими системными библиотеками.
# Версию узнаём по редиректу страницы релизов (без API: у него лимит запросов)
TAG=$(curl -fsSI https://github.com/matrix-construct/tuwunel/releases/latest \
  | tr -d '\r' | awk 'tolower($1)=="location:"{print $2}' | sed 's#.*/tag/##' | tail -1) || true
[ -n "$TAG" ] || TAG="v1.9.4"
# Имя файла берём со страницы релиза (оно меняется от версии к версии)
NAME=$(curl -fsSL "https://github.com/matrix-construct/tuwunel/releases/expanded_assets/${TAG}" \
  | grep -o '[^"/]*x86_64-v1-linux-gnu[^"/]*docker\.tar\.gz' | grep -v debuginfo | grep -- '-all-' | head -1) || true
if [ -z "$NAME" ]; then
  TAG="v1.9.4"; NAME="v1.9.4-release-all-x86_64-v1-linux-gnu-tuwunel-docker.tar.gz"
fi
echo "Версия: $TAG ($NAME)"
URL="https://github.com/matrix-construct/tuwunel/releases/download/${TAG}/${NAME}"
curl -fL -o tmp/img.tgz "$URL" || { echo "Не скачалось: $URL"; exit 1; }

cd tmp
mkdir -p img root
tar -xzf img.tgz -C img
for L in $(grep -o 'blobs/sha256/[0-9a-f]*' img/manifest.json | sort -u); do
  case "$(head -c4 "img/$L" | od -An -tx1 | tr -d ' ')" in
    28b52ffd) if command -v zstd >/dev/null; then zstd -dc "img/$L" | tar -xf - -C root 2>/dev/null || true
              else
                # zstd нет — распаковываем Python-модулем во временной папке
                [ -d py ] || python3 -m pip install --quiet --disable-pip-version-check --target py zstandard
                PYTHONPATH=py python3 -c 'import sys,zstandard; zstandard.ZstdDecompressor().copy_stream(open(sys.argv[1],"rb"), sys.stdout.buffer)' "img/$L" \
                  | tar -xf - -C root 2>/dev/null || true
              fi ;;
    1f8b*)    tar -xzf "img/$L" -C root 2>/dev/null || true ;;
    *)        tar -xf "img/$L" -C root 2>/dev/null || true ;;
  esac
done

BIN=$(find root -type f -name tuwunel | head -1)
[ -n "$BIN" ] || { echo "В сборке не найден tuwunel"; exit 1; }
cp "$BIN" "$DIR/bin/tuwunel"; chmod 700 "$DIR/bin/tuwunel"
mkdir -p "$DIR/rt"
CA=$(find root -name ca-certificates.crt | head -1)
[ -n "$CA" ] && cp "$CA" "$DIR/rt/ca.crt"
LIBDIR=root/usr/lib/x86_64-linux-gnu
if [ -e "$LIBDIR/ld-linux-x86-64.so.2" ]; then
  rm -rf "$DIR/rt/lib"; cp -a "$LIBDIR" "$DIR/rt/lib"
  RUNCMD="\"$DIR/rt/lib/ld-linux-x86-64.so.2\" --library-path \"$DIR/rt/lib\" \"$DIR/bin/tuwunel\""
else
  RUNCMD="\"$DIR/bin/tuwunel\""   # статическая сборка, библиотеки не нужны
fi
cd "$DIR"; rm -rf tmp

cat > "$DIR/tw" <<TW
#!/usr/bin/env bash
export SSL_CERT_FILE="\${SSL_CERT_FILE:-$DIR/rt/ca.crt}"
exec $RUNCMD "\$@"
TW
chmod 700 "$DIR/tw"
echo "Проверка: $("$DIR/tw" --version 2>&1 | head -1)"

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
exec "$DIR/tw" -c "$DIR/tuwunel.toml"
RUN
chmod 700 run.sh

curl -fsSL https://raw.githubusercontent.com/chex9253665799-beep/messenger/main/alwaysdata/add-user.sh -o "$DIR/add-user.sh" && chmod 700 "$DIR/add-user.sh"

echo
echo "Готово. Команда для сайта alwaysdata:  $DIR/run.sh"
echo "Имя сервера: $DOMAIN"
echo "Новый пользователь: bash ~/tuwunel/add-user.sh"
