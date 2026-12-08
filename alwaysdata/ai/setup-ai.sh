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
SETUP_AI=y
if [ -s "$DIR/api.key" ] || [ -s "$DIR/gigachat.key" ]; then
  read -rp "ИИ уже настроен ($(cat "$DIR/provider" 2>/dev/null || echo gigachat)). Сменить? (y/N): " CH
  [ "${CH:-n}" = "y" ] || [ "${CH:-n}" = "Y" ] || SETUP_AI=n
fi
if [ "$SETUP_AI" = y ]; then
echo
echo "Какой ИИ подключить?"
echo "  1) Mistral    — Франция, бесплатный план Experiment"
echo "  2) Groq       — бесплатный план, не учится на ваших данных"
echo "  3) OpenRouter — бесплатные модели (:free), малые лимиты"
echo "  4) GigaChat   — Сбер"
read -rp "Номер [1]: " N
case "${N:-1}" in
  2) P=groq ;; 3) P=openrouter ;; 4) P=gigachat ;; *) P=mistral ;;
esac
printf '%s' "$P" > "$DIR/provider"
echo
if [ "$P" = gigachat ]; then
  echo "Вставьте «Authorization key» из кабинета GigaChat (символы не отображаются):"
else
  echo "Вставьте API-ключ $P (символы не отображаются):"
fi
read -rs KEY; echo
[ -n "$KEY" ] || { echo "Ключ пустой — запустите скрипт ещё раз."; exit 1; }
rm -f "$DIR/gigachat.key"
printf '%s' "$KEY" > "$DIR/api.key"; unset KEY
chmod 600 "$DIR/api.key" "$DIR/provider"
fi
echo
read -rp "Подключить поиск YouTube? Нужен ключ YouTube Data API (y/N): " YT
if [ "${YT:-n}" = "y" ] || [ "${YT:-n}" = "Y" ] || [ "${YT:-n}" = "д" ]; then
  echo "Вставьте ключ YouTube Data API (символы не отображаются):"
  read -rs YKEY; echo
  if [ -n "$YKEY" ]; then printf '%s' "$YKEY" > "$DIR/youtube.key"; chmod 600 "$DIR/youtube.key"; fi
  unset YKEY
fi
python3 -m py_compile "$DIR/server.py"
echo
echo "Готово. Добавьте сайт в alwaysdata:"
echo "  Адрес:   $(whoami).alwaysdata.net/ai"
echo "  Тип:     Программа пользователя"
echo "  Команда: $DIR/run.sh"
