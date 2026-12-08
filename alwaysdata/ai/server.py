#!/usr/bin/env python3
"""Сатурн: посредник между окном «ИИ-помощник» и выбранным ИИ (GigaChat, Mistral, Groq, OpenRouter).

- Пускает только пользователей своего Matrix-сервера (проверка токена через /whoami).
- Ключ GigaChat хранится в ~/saturn-ai/gigachat.key и в браузер не попадает.
- Запускается alwaysdata как «Программа пользователя» (IP и PORT из окружения).
"""
import json
import os
import ssl
import threading
import time
import urllib.error
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOME = os.path.expanduser("~")
DIR = os.path.join(HOME, "saturn-ai")
MATRIX = os.environ.get("MATRIX_URL", f"https://{os.environ.get('USER', '')}.alwaysdata.net")
# Какой ИИ использовать: файл ~/saturn-ai/provider (gigachat | mistral | groq | openrouter)
PROVIDERS = {
    "mistral": ("https://api.mistral.ai/v1/chat/completions", "mistral-small-latest"),
    "groq": ("https://api.groq.com/openai/v1/chat/completions", "openai/gpt-oss-120b"),
    "openrouter": ("https://openrouter.ai/api/v1/chat/completions", "openrouter/free"),
}


def provider():
    try:
        with open(os.path.join(DIR, "provider"), encoding="utf-8") as f:
            name = f.read().strip().lower()
    except FileNotFoundError:
        name = "gigachat"
    return name


def model_for(name):
    try:
        with open(os.path.join(DIR, "model"), encoding="utf-8") as f:
            m = f.read().strip()
            if m:
                return m
    except FileNotFoundError:
        pass
    return PROVIDERS.get(name, ("", MODEL_DEFAULT))[1]


OAUTH_URL = os.environ.get("GIGA_OAUTH", "https://ngw.devices.sberbank.ru:9443/api/v2/oauth")
CHAT_URL = os.environ.get("GIGA_CHAT", "https://gigachat.devices.sberbank.ru/api/v1/chat/completions")
SCOPE = os.environ.get("GIGA_SCOPE", "GIGACHAT_API_PERS")
MODEL_DEFAULT = os.environ.get("GIGA_MODEL", "GigaChat")
SYSTEM = ("Ты — ИИ-помощник в мессенджере «Сатурн». Отвечай по-русски, понятно и по делу. "
          "Если не уверен — так и скажи.")

# Сертификаты Сбера выпущены российским УЦ Минцифры — добавляем его корень к стандартным
SSL_CTX = ssl.create_default_context()
_ca = os.path.join(DIR, "russian_trusted_root_ca.pem")
if os.path.exists(_ca):
    SSL_CTX.load_verify_locations(_ca)

_lock = threading.Lock()          # у физлица GigaChat — один поток
_token = {"value": None, "exp": 0.0}
_users = {}                        # кэш проверенных Matrix-токенов: token -> (user, до какого времени)


def _post(url, headers, body, timeout=60):
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as r:
        return json.loads(r.read().decode())


def read_key():
    for name in ("api.key", "gigachat.key"):
        try:
            with open(os.path.join(DIR, name), encoding="utf-8") as f:
                return f.read().strip()
        except FileNotFoundError:
            continue
    raise FileNotFoundError("key")


def ask(messages):
    name = provider()
    if name in PROVIDERS:
        url = PROVIDERS[name][0]
        headers = {"Authorization": f"Bearer {read_key()}", "Content-Type": "application/json"}
        if name == "openrouter":
            headers["X-Title"] = "Saturn"
    else:  # GigaChat
        url = CHAT_URL
        headers = {"Authorization": f"Bearer {giga_token()}", "Content-Type": "application/json",
                   "Accept": "application/json"}
    body = json.dumps({"model": model_for(name), "messages": messages}).encode()
    data = _post(url, headers, body, timeout=120)
    return data["choices"][0]["message"]["content"]


def giga_token():
    if _token["value"] and time.time() < _token["exp"] - 60:
        return _token["value"]
    key = read_key()
    data = _post(OAUTH_URL, {
        "Authorization": f"Basic {key}",
        "RqUID": str(uuid.uuid4()),
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json",
    }, f"scope={SCOPE}".encode())
    _token["value"] = data["access_token"]
    _token["exp"] = data.get("expires_at", 0) / 1000 or time.time() + 1500
    return _token["value"]


def matrix_user(auth_header):
    if not auth_header.startswith("Bearer "):
        return None
    tok = auth_header[7:]
    hit = _users.get(tok)
    if hit and hit[1] > time.time():
        return hit[0]
    req = urllib.request.Request(MATRIX + "/_matrix/client/v3/account/whoami",
                                 headers={"Authorization": auth_header})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            user = json.loads(r.read().decode()).get("user_id")
    except (urllib.error.URLError, ValueError):
        return None
    if user:
        _users[tok] = (user, time.time() + 600)
    return user


# ---------- YouTube: поиск и популярное через официальный YouTube Data API ----------
YT_API = "https://www.googleapis.com/youtube/v3"
_yt_cache = {}   # запрос -> (ответ, до какого времени); экономим бесплатную квоту


def yt_key():
    with open(os.path.join(DIR, "youtube.key"), encoding="utf-8") as f:
        return f.read().strip()


def yt_get(path, params):
    import urllib.parse
    params = dict(params, key=yt_key())
    url = f"{YT_API}/{path}?{urllib.parse.urlencode(params)}"
    with urllib.request.urlopen(url, timeout=30, context=SSL_CTX) as r:
        return json.loads(r.read().decode())


def yt_items(data):
    out = []
    for it in data.get("items", []):
        vid = it["id"]["videoId"] if isinstance(it.get("id"), dict) else it.get("id")
        sn = it.get("snippet", {})
        if not vid:
            continue
        thumbs = sn.get("thumbnails", {})
        thumb = (thumbs.get("medium") or thumbs.get("high") or thumbs.get("default") or {}).get("url")
        out.append({"id": vid, "title": sn.get("title", ""), "channel": sn.get("channelTitle", ""),
                    "thumb": thumb, "published": sn.get("publishedAt", "")[:10]})
    return out


def youtube(kind, q=""):
    ck = f"{kind}:{q}"
    hit = _yt_cache.get(ck)
    if hit and hit[1] > time.time():
        return hit[0]
    if kind == "popular":
        data = yt_get("videos", {"part": "snippet", "chart": "mostPopular", "regionCode": "RU",
                                 "maxResults": 24, "hl": "ru"})
    else:
        data = yt_get("search", {"part": "snippet", "type": "video", "q": q[:120], "maxResults": 24,
                                 "relevanceLanguage": "ru", "safeSearch": "moderate"})
    res = yt_items(data)
    _yt_cache[ck] = (res, time.time() + (1800 if kind == "popular" else 900))
    if len(_yt_cache) > 500:
        _yt_cache.clear()
    return res


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):   # не пишем запросы в журнал
        pass

    def do_GET(self):
        import urllib.parse
        u = urllib.parse.urlparse(self.path)
        if "/yt/" not in u.path:
            return self._send(200, {"ok": True, "service": "Сатурн ИИ"})
        if not matrix_user(self.headers.get("Authorization", "")):
            return self._send(401, {"error": "Войдите в «Сатурн» заново."})
        q = urllib.parse.parse_qs(u.query).get("q", [""])[0].strip()
        try:
            if u.path.rstrip("/").endswith("/yt/search") and q:
                return self._send(200, {"items": youtube("search", q)})
            return self._send(200, {"items": youtube("popular")})
        except FileNotFoundError:
            return self._send(503, {"error": "Поиск YouTube не настроен: нет ключа на сервере."})
        except urllib.error.HTTPError as e:
            msg = "Дневной лимит поиска YouTube исчерпан, попробуйте завтра." if e.code == 403 else f"YouTube ответил ошибкой {e.code}."
            return self._send(502, {"error": msg})
        except (urllib.error.URLError, KeyError, ValueError, ssl.SSLError):
            return self._send(502, {"error": "Нет связи с YouTube."})

    def do_POST(self):
        if not self.path.rstrip("/").endswith("/chat"):
            return self._send(404, {"error": "Не найдено"})
        if not matrix_user(self.headers.get("Authorization", "")):
            return self._send(401, {"error": "Войдите в «Сатурн» заново."})
        try:
            n = min(int(self.headers.get("Content-Length", "0")), 200_000)
            msgs = json.loads(self.rfile.read(n).decode()).get("messages", [])
            clean = [{"role": "system", "content": SYSTEM}]
            for m in msgs[-12:]:
                if m.get("role") in ("user", "assistant") and isinstance(m.get("content"), str):
                    clean.append({"role": m["role"], "content": m["content"][:4000]})
        except (ValueError, AttributeError):
            return self._send(400, {"error": "Неверный запрос"})
        try:
            with _lock:
                answer = ask(clean)
            return self._send(200, {"answer": answer})
        except FileNotFoundError:
            return self._send(503, {"error": "ИИ не настроен: нет ключа на сервере."})
        except urllib.error.HTTPError as e:
            if e.code == 401:
                _token["value"] = None
            return self._send(502, {"error": ("Слишком много вопросов подряд — подождите минуту." if e.code == 429 else f"ИИ ответил ошибкой {e.code}. Попробуйте позже.")})
        except (urllib.error.URLError, KeyError, ValueError, ssl.SSLError):
            return self._send(502, {"error": "Не удалось связаться с ИИ."})


if __name__ == "__main__":
    host = os.environ.get("IP", "::")
    port = int(os.environ.get("PORT", "8300"))
    ThreadingHTTPServer.address_family = __import__("socket").AF_INET6 if ":" in host else __import__("socket").AF_INET
    ThreadingHTTPServer((host, port), Handler).serve_forever()
