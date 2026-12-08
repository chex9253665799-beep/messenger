#!/usr/bin/env bash
# Печатает ссылку-приглашение в «Сатурн»: код регистрации уже подставлен.
# Запуск: bash ~/invite-link.sh
set -euo pipefail
D="$(whoami).alwaysdata.net"
T=$(cat "$HOME/tuwunel/secret")
echo
echo "Ссылка для регистрации (отправляйте только своим):"
echo "https://$D/chat/#/register/$D/?token=$T"
echo
