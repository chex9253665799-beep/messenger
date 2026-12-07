#!/usr/bin/env bash
# Ставит/обновляет веб-приложение «Серёга» в ~/serega-web. Запуск: bash deploy-web.sh
set -euo pipefail
URL="https://github.com/chex9253665799-beep/messenger/releases/latest/download/serega-web.tar.gz"
DST="$HOME/serega-web"
TMP="$HOME/.serega-web-new"
rm -rf "$TMP"; mkdir -p "$TMP"
echo "Скачиваю последнюю сборку..."
curl -fL "$URL" | tar -xz -C "$TMP"
[ -f "$TMP/index.html" ] || { echo "В архиве нет index.html"; exit 1; }
# Хостинг может отдавать файлы и с префиксом /chat/ — ссылка на саму себя закрывает оба случая
ln -sfn . "$TMP/chat"
rm -rf "$DST.old"; [ -d "$DST" ] && mv "$DST" "$DST.old"
mv "$TMP" "$DST"; rm -rf "$DST.old"
echo "Готово: $DST ($(du -sh "$DST" | cut -f1))"
echo "Адрес: https://$(whoami).alwaysdata.net/chat/"
