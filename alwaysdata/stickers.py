#!/usr/bin/env python3
"""Загружает стикеры и эмодзи «Сатурн» на свой Matrix-сервер.

Запуск на сервере:  python3 stickers.py
Спросит логин и пароль администратора (пароль не показывается и никуда не сохраняется).

Что делает:
  1. скачивает картинки стикеров из репозитория messenger;
  2. загружает их на ВАШ сервер;
  3. создаёт комнату «Стикеры Сатурн» с набором;
  4. добавляет набор во все комнаты, где у вас есть права, — там его увидят все участники;
  5. делает набор «избранным» для вас (он виден в любом чате);
  6. выходит из сессии, чтобы токен нигде не остался.
"""
import getpass
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

SERVER = f"https://{os.environ.get('USER') or getpass.getuser()}.alwaysdata.net"
RAW = "https://raw.githubusercontent.com/chex9253665799-beep/messenger/main/web/"
PACK_KEY = "saturn"
EMOJI_KEY = "saturn-emoji"
ROOM_NAME = "Стикеры Сатурн"
ZVERI_KEY = "saturn-zveri"
ZVERI = [('medved-privet', 'Привет!'), ('medved-obnimayu', 'Обнимаю'), ('medved-haha', 'Ха-ха!'), ('medved-ustal', 'Устал…'), ('lisa-hitro', 'Хитро…'), ('lisa-ok', 'Ок'), ('lisa-spasibo', 'Спасибо!'), ('lisa-nunu', 'Ну-ну'), ('ezhik-privet', 'Привет!'), ('ezhik-zhdu', 'Жду…'), ('ezhik-ura', 'Ура!'), ('ezhik-grustno', 'Грустно'), ('kot-mur', 'Мур'), ('kot-haha', 'Ха-ха!'), ('kot-ok', 'Ок'), ('kot-splyu', 'Сплю'), ('sova-hm', 'Хм…'), ('sova-molodec', 'Молодец!'), ('sova-ogo', 'Ого!'), ('sova-uchu', 'Учу'), ('zayac-pishu', 'Пишу!'), ('zayac-begu', 'Уже бегу!'), ('zayac-spasibo', 'Спасибо!'), ('zayac-vot', 'Вот!')]
EMOJI = [
    ("da", "да"), ("dumayu", "хм"), ("galochka", "галочка"), ("grustno", "грустно"),
    ("kofe", "кофе"), ("krasota", "красота"), ("luna", "луна"), ("lyublyu", "люблю"),
    ("net", "нет"), ("ogon", "огонь"), ("oho", "ого"), ("ok", "ок"),
    ("planeta", "сатурн"), ("privet", "привет"), ("raketa", "ракета"), ("serdce", "сердце"),
    ("smeyus", "хаха"), ("spasibo", "спасибо"), ("splyu", "сплю"), ("super", "супер"),
    ("ura", "ура"), ("zhdu", "жду"), ("zlyus", "злюсь"), ("zvezda", "звезда"),
]
STICKERS = [
    ("privet", "Привет!"), ("ok", "Ок"), ("da", "Да!"), ("net", "Нет"),
    ("spasibo", "Спасибо!"), ("super", "Супер!"), ("smeyus", "Ха-ха!"), ("lyublyu", "Люблю"),
    ("ura", "Ура!"), ("oho", "Ого!"), ("krasota", "Красота"), ("dumayu", "Хм…"),
    ("zhdu", "Жду…"), ("grustno", "Грустно"), ("zlyus", "Злюсь!"), ("splyu", "Сплю"),
]

token = None


def api(method, path, body=None, raw=None, ctype="application/json"):
    url = SERVER + path
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(url, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", ctype)
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        msg = e.read().decode(errors="replace")
        raise RuntimeError(f"{method} {path}: {e.code} {msg[:200]}") from None


def q(s):
    return urllib.parse.quote(s, safe="")


def main():
    global token
    print(f"Сервер: {SERVER}")
    user = input("Логин администратора: ").strip()
    pwd = getpass.getpass("Пароль: ")
    res = api("POST", "/_matrix/client/v3/login", {
        "type": "m.login.password",
        "identifier": {"type": "m.id.user", "user": user},
        "password": pwd,
        "initial_device_display_name": "Загрузка стикеров",
    })
    token, me = res["access_token"], res["user_id"]
    del pwd
    print(f"Вошли как {me}")

    try:
        def upload(folder, key, size):
            with urllib.request.urlopen(f"{RAW}{folder}/{key}.png", timeout=60) as r:
                png = r.read()
            up = api("POST", "/_matrix/media/v3/upload?filename=" + q(key + ".png"),
                     raw=png, ctype="image/png")
            return up["content_uri"], {"w": size, "h": size, "mimetype": "image/png", "size": len(png)}

        images = {}
        for key, title in STICKERS:
            url, info = upload("stickers", key, 384)
            images[key] = {"url": url, "body": title, "info": info, "usage": ["sticker"]}
            print(f"  стикер: {title}")
        pack = {
            "pack": {"display_name": "Сатурн", "avatar_url": images["privet"]["url"],
                     "usage": ["sticker"], "attribution": "Сатурн"},
            "images": images,
        }

        emojis = {}
        for key, code in EMOJI:
            url, info = upload("emoji", key, 128)
            emojis[key] = {"url": url, "body": code, "info": info, "usage": ["emoticon"]}
            print(f"  эмодзи: :{key}: ({code})")
        epack = {
            "pack": {"display_name": "Сатурн эмодзи", "avatar_url": emojis["planeta"]["url"],
                     "usage": ["emoticon"], "attribution": "Сатурн"},
            "images": emojis,
        }

        zveri = {}
        for key, title in ZVERI:
            url, info = upload("zveri", key, 384)
            zveri[key] = {"url": url, "body": title, "info": info, "usage": ["sticker"]}
            print(f"  зверята: {title}")
        zpack = {
            "pack": {"display_name": "Сатурн-зверята", "avatar_url": zveri["medved-privet"]["url"],
                     "usage": ["sticker"], "attribution": "Сатурн"},
            "images": zveri,
        }

        # Комната-хранилище: берём существующую или создаём
        joined = api("GET", "/_matrix/client/v3/joined_rooms").get("joined_rooms", [])
        room = None
        for rid in joined:
            try:
                if api("GET", f"/_matrix/client/v3/rooms/{q(rid)}/state/m.room.name/").get("name") == ROOM_NAME:
                    room = rid
                    break
            except RuntimeError:
                pass
        if not room:
            room = api("POST", "/_matrix/client/v3/createRoom", {
                "name": ROOM_NAME,
                "topic": "Наборы стикеров и эмодзи. Настройки комнаты → Эмодзи и стикеры → в избранное.",
                "preset": "public_chat",
                "visibility": "private",
                "creation_content": {"m.federate": False},
            })["room_id"]
        targets = [room] + [r for r in joined if r != room]

        ok = 0
        for rid in targets:
            try:
                api("PUT", f"/_matrix/client/v3/rooms/{q(rid)}/state/im.ponies.room_emotes/{PACK_KEY}", pack)
                api("PUT", f"/_matrix/client/v3/rooms/{q(rid)}/state/im.ponies.room_emotes/{EMOJI_KEY}", epack)
                api("PUT", f"/_matrix/client/v3/rooms/{q(rid)}/state/im.ponies.room_emotes/{ZVERI_KEY}", zpack)
                ok += 1
            except RuntimeError:
                pass  # нет прав в этой комнате — пропускаем
        print(f"Набор добавлен в комнат: {ok}")

        # Избранное для себя: стикеры видны в любом чате
        path = f"/_matrix/client/v3/user/{q(me)}/account_data/im.ponies.emote_rooms"
        try:
            fav = api("GET", path)
        except RuntimeError:
            fav = {}
        fav.setdefault("rooms", {}).setdefault(room, {})[PACK_KEY] = {}
        fav["rooms"][room][EMOJI_KEY] = {}
        fav["rooms"][room][ZVERI_KEY] = {}
        api("PUT", path, fav)
        print("Наборы «Сатурн» (стикеры, зверята и эмодзи) добавлены вам в избранное.")
    finally:
        try:
            api("POST", "/_matrix/client/v3/logout", {})
        except RuntimeError:
            pass
        token = None
    print("Готово. Обновите «Сатурн» (Ctrl+Shift+R) и откройте стикеры в любом чате.")


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, KeyError, urllib.error.URLError) as e:
        sys.exit(f"Ошибка: {e}")
