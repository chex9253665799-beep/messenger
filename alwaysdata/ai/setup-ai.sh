#!/usr/bin/env bash
# Установка ИИ-помощника «Сатурна». Запуск: bash setup-ai.sh
set -euo pipefail
DIR="$HOME/saturn-ai"
REPO="https://raw.githubusercontent.com/chex9253665799-beep/messenger/main/alwaysdata/ai"
mkdir -p "$DIR"; chmod 700 "$DIR"
curl -fsSL "$REPO/server.py" -o "$DIR/server.py"
# Корневой сертификат УЦ Минцифры (им подписаны сертификаты Сбера)
curl -fsSL https://gu-st.ru/content/lending/russian_trusted_root_ca_pem.crt -o "$DIR/russian_trusted_root_ca.pem" \
  || echo "Внимание: не скачался сертификат Минцифры — без него GigaChat может не подключиться."
cat > "$DIR/run.sh" <<RUN
#!/usr/bin/env bash
exec python3 "$DIR/server.py"
RUN
chmod 700 "$DIR/run.sh"
if [ ! -s "$DIR/gigachat.key" ]; then
  echo
  echo "Вставьте «Authorization key» из личного кабинета GigaChat (символы не отображаются):"
  read -rs KEY; echo
  [ -n "$KEY" ] || { echo "Ключ пустой — запустите скрипт ещё раз."; exit 1; }
  printf '%s' "$KEY" > "$DIR/gigachat.key"; unset KEY
  chmod 600 "$DIR/gigachat.key"
fi
python3 -m py_compile "$DIR/server.py"
echo
echo "Готово. Добавьте сайт в alwaysdata:"
echo "  Адрес:   $(whoami).alwaysdata.net/ai"
echo "  Тип:     Программа пользователя"
echo "  Команда: $DIR/run.sh"
