#!/usr/bin/env python3
"""Превращает исходники Cinny в «Сатурн»: название, иконки, звуки, только свой сервер.

Запуск из папки с исходниками Cinny:  python3 brand.py <папка web/> <сервер>
"""
import json, re, shutil, sys
from pathlib import Path

WEB = Path(sys.argv[1]).resolve()
SERVER = sys.argv[2]
NAME = "Сатурн"
BASE = "/chat/"
src = Path(".")
problems = []


def sub(path, old, new, count_required=True):
    p = src / path
    if not p.exists():
        problems.append(f"нет файла {path}")
        return
    t = p.read_text(encoding="utf-8")
    if old not in t:
        if count_required:
            problems.append(f"{path}: не найдено «{old[:40]}»")
        return
    p.write_text(t.replace(old, new), encoding="utf-8")


# 1. Адрес приложения: https://<сервер>/chat/
sub("build.config.ts", "base: '/'", f"base: '{BASE}'")

# 2. Только наш сервер, без чужих каталогов и комнат
cfg = json.loads((src / "config.json").read_text(encoding="utf-8"))
cfg["defaultHomeserver"] = 0
cfg["homeserverList"] = [SERVER]
cfg["allowCustomHomeservers"] = False
cfg["featuredCommunities"] = {"openAsDefault": False, "spaces": [], "rooms": [], "servers": []}
cfg["hashRouter"] = {"enabled": True, "basename": "/"}   # не нужны переадресации на хостинге
(src / "config.json").write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")

# 3. Название
html = (src / "index.html").read_text(encoding="utf-8")
html = html.replace("<title>Cinny</title>", f"<title>{NAME}</title>")
html = re.sub(r'content="Cinny"', f'content="{NAME}"', html)
html = html.replace('href="/manifest.json"', 'href="./manifest.json"')
html = re.sub(r'<meta property="og:(url|image)"[^>]*/>\s*', "", html)  # без ссылок на cinny.in
html = html.replace('lang="en"', 'lang="ru"')
(src / "index.html").write_text(html, encoding="utf-8")

man = json.loads((src / "public/manifest.json").read_text(encoding="utf-8"))
man.update(name=NAME, short_name=NAME, description="Свой мессенджер", lang="ru",
           theme_color="#1b1d3a", background_color="#ffffff", start_url="./", scope="./")
(src / "public/manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=2), encoding="utf-8")

sub("src/app/components/splash-screen/SplashScreen.tsx", "            Cinny\n", f"            {NAME}\n")
sub("src/app/pages/auth/AuthRoot.tsx", '<Text size="H3">Cinny</Text>', f'<Text size="H3">{NAME}</Text>')
sub("src/app/pages/AccountSelector.tsx", "Welcome to Cinny", f"Добро пожаловать в «{NAME}»", False)
sub("src/app/features/settings/notifications/SystemNotification.tsx", "brand: 'Cinny'", f"brand: '{NAME}'", False)
ua = src / "src/app/utils/user-agent.ts"
if ua.exists():
    ua.write_text(ua.read_text(encoding="utf-8").replace("Cinny Web", f"{NAME} Web"), encoding="utf-8")

# Сообщения «пузырями», как в Telegram/WhatsApp
sub("src/app/state/settings.ts", "messageLayout: 0,", "messageLayout: 2,")

# 4. Иконки и логотип
for f in (WEB / "icons").glob("android-chrome-*.png"):
    shutil.copy(f, src / "public/res/android" / f.name)
for f in (WEB / "icons").glob("apple-touch-icon-*.png"):
    shutil.copy(f, src / "public/res/apple" / f.name)
shutil.copy(WEB / "icons/favicon.ico", src / "public/favicon.ico")
shutil.copy(WEB / "icon.svg", src / "public/res/svg/cinny.svg")

# 5. Свои звуки
for f in (WEB / "sound").glob("*.ogg"):
    shutil.copy(f, src / "public/sound" / f.name)

if problems:
    print("Предупреждения (сборка продолжится):")
    for p in problems:
        print("  -", p)
if any("build.config.ts" in p for p in problems):
    sys.exit("Не удалось задать адрес /chat/ — остановка")
print(f"Готово: {NAME}, сервер {SERVER}, адрес {BASE}")
