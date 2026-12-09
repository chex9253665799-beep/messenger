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


def sub_once(path, old, new):
    """Как sub, но только первое вхождение (рендер видео идёт раньше аудио/файлов)."""
    p = src / path
    t = p.read_text(encoding="utf-8")
    i = t.find("const height = scaleYDimension(rInfo.w(videoInfo)")
    j = t.find(old, i if i >= 0 else 0)
    if i < 0 or j < 0:
        problems.append(f"{path}: место для кружка не найдено")
        return
    p.write_text(t[:j] + new + t[j + len(old):], encoding="utf-8")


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
           theme_color="#7C4DFF", background_color="#ffffff", start_url="./", scope="./")
(src / "public/manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=2), encoding="utf-8")

sub("src/app/components/splash-screen/SplashScreen.tsx", "            Cinny\n", f"            {NAME}\n")
sub("src/app/pages/auth/AuthRoot.tsx", '<Text size="H3">Cinny</Text>', f'<Text size="H3">{NAME}</Text>')
sub("src/app/pages/client/WelcomePage.tsx", "Yet another matrix client.{' '}", "Свой защищённый мессенджер.{' '}", False)
sub("src/app/pages/AccountSelector.tsx", "Welcome to Cinny", f"Добро пожаловать в «{NAME}»", False)
sub("src/app/features/settings/notifications/SystemNotification.tsx", "brand: 'Cinny'", f"brand: '{NAME}'", False)
ua = src / "src/app/utils/user-agent.ts"
if ua.exists():
    ua.write_text(ua.read_text(encoding="utf-8").replace("Cinny Web", f"{NAME} Web"), encoding="utf-8")

# Сообщения «пузырями», как в Telegram/WhatsApp
sub("src/app/state/settings.ts", "messageLayout: 0,", "messageLayout: 2,")

# Привычно, как в WhatsApp: свои сообщения справа, аватары в списке чатов,
# свежие чаты сверху, 24-часовое время, русская дата, без боковой панели участников
for old, new in [
    ("bubbleOwnRight: false,", "bubbleOwnRight: true,"),
    ("roomListShowAvatar: false,", "roomListShowAvatar: true,"),
    ("roomListByActivity: false,", "roomListByActivity: true,"),
    ("isPeopleDrawer: true,", "isPeopleDrawer: false,"),
    ("hour24Clock: false,", "hour24Clock: true,"),
    ("dateFormatString: 'D MMM YYYY',", "dateFormatString: 'DD.MM.YYYY',"),
    ("urlPreview: true,", "urlPreview: false,"),   # сервер не ходит по ссылкам из чатов
]:
    sub("src/app/state/settings.ts", old, new, False)

reg = "src/app/pages/auth/register/PasswordRegisterForm.tsx"
sub(reg, "'Registration Token (Optional)'", "'Код приглашения (необязательно)'", False)
sub(reg, "'Registration Token'", "'Код приглашения'", False)
sub(reg, "'Email (Optional)'", "'Почта (необязательно)'", False)
sub(reg, ": 'Email'", ": 'Почта'", False)

# Фирменные цвета «Сатурна» (фиолетовый → розовый, как значок)
def recolor():
    p = src / "src/colors.css.ts"
    t = p.read_text(encoding="utf-8")
    a = t.find("export const silverTheme = createTheme(color, {")
    b = t.find("  Secondary: {", a)
    if a < 0 or b < 0:
        problems.append("colors.css.ts: не найдена светлая тема")
        return
    light = """export const silverTheme = createTheme(color, {
  Background: {
    Container: '#F3F0FA',
    ContainerHover: '#EBE6F7',
    ContainerActive: '#E2DCF3',
    ContainerLine: '#D8D0EE',
    OnContainer: '#1B1636',
  },

  Surface: {
    Container: '#FFFFFF',
    ContainerHover: '#F6F3FD',
    ContainerActive: '#EEE9FA',
    ContainerLine: '#E4DDF6',
    OnContainer: '#1B1636',
  },

  SurfaceVariant: {
    Container: '#F1ECFC',
    ContainerHover: '#E8E1FA',
    ContainerActive: '#DFD6F7',
    ContainerLine: '#D5CBF3',
    OnContainer: '#1B1636',
  },

  Primary: {
    Main: '#7C4DFF',
    MainHover: '#6F40F5',
    MainActive: '#6436EA',
    MainLine: '#5A2EDC',
    OnMain: '#FFFFFF',
    Container: '#E9E0FF',
    ContainerHover: '#DFD3FF',
    ContainerActive: '#D5C6FF',
    ContainerLine: '#CAB8FF',
    OnContainer: '#3A1C99',
  },

"""
    t = t[:a] + light + t[b:]
    # тёмная тема: акцент розово-фиолетовый
    t = t.replace("Main: '#BDB6EC'", "Main: '#C9A7FF'").replace("MainHover: '#B2AAE9'", "MainHover: '#BE98FF'") \
         .replace("MainActive: '#ADA3E8'", "MainActive: '#B48AFF'").replace("MainLine: '#A79DE6'", "MainLine: '#AA7DFF'") \
         .replace("OnMain: '#2C2843'", "OnMain: '#241446'").replace("Container: '#413C65'", "Container: '#3A2A66'")
    p.write_text(t, encoding="utf-8")
    # светлая тема по умолчанию = наша
    sub("src/app/hooks/useTheme.ts",
        "classNames: [lightTheme, onLightFontWeight, 'prism-light'],",
        "classNames: ['silver-theme', silverTheme, onLightFontWeight, 'prism-light'],")
recolor()

# Русский интерфейс: тексты в исходниках Cinny зашиты прямо в разметку,
# поэтому меняем их по словарю web/ru.tsv — только текст между тегами и подписи полей.
def translate():
    pairs = []
    for line in (WEB / "ru.tsv").read_text(encoding="utf-8").splitlines():
        if "\t" in line:
            en, ru = line.split("\t", 1)
            pairs.append((en.strip(), ru.strip()))
    pairs.sort(key=lambda x: -len(x[0]))
    total = 0
    for f in (src / "src").rglob("*.tsx"):
        t = f.read_text(encoding="utf-8")
        orig = t
        for en, ru in pairs:
            words = r"\s+".join(re.escape(w) for w in en.split())
            t, n1 = re.subn(r"(>\s*)" + words + r"(\s*<)", lambda m: m.group(1) + ru + m.group(2), t)
            t, n2 = re.subn(r'\b((?:placeholder|title|aria-label|label|alt)=")' + words + '"',
                            lambda m: m.group(1) + ru + '"', t)
            total += n1 + n2
        if t != orig:
            f.write_text(t, encoding="utf-8")
    # отдельные строки в коде (даты, подсказка в поле ввода)
    lits = {"Today": "Сегодня", "Yesterday": "Вчера",
            "Send an encrypted message...": "Зашифрованное сообщение…",
            "Send a message...": "Сообщение…"}
    for f in (src / "src").rglob("*.ts*"):
        t = f.read_text(encoding="utf-8")
        o = t
        for en, ru in lits.items():
            t = t.replace(f"'{en}'", f"'{ru}'")
        if t != o:
            f.write_text(t, encoding="utf-8")
            total += 1
    # Второй словарь: подписи и пояснения в атрибутах и объектах (title=, description=, name: …)
    pairs2 = []
    for line in (WEB / "ru2.tsv").read_text(encoding="utf-8").splitlines():
        if "\t" in line:
            en, ru = line.split("\t", 1)
            pairs2.append((en, ru))
    pairs2.sort(key=lambda x: -len(x[0]))
    keys = r"(?:description|title|placeholder|label|aria-label|tooltip|text|name|heading|subtitle)"
    compiled = []
    for en, ru in pairs2:
        e = re.escape(en)
        compiled.append((en, ru, [
            re.compile(r"(\b" + keys + r"=\{?)([\"'])" + e + r"\2"),
            re.compile(r"(\b" + keys + r":\s*)([\"'])" + e + r"\2"),
            re.compile(r"(\?\s*)([\"'])" + e + r"\2(?=\s*:)"),
        ]))
    for f in list((src / "src").rglob("*.tsx")) + list((src / "src/app").rglob("*.ts")):
        t = f.read_text(encoding="utf-8")
        o = t
        for en, ru, pats in compiled:
            if en not in t:
                continue
            for pat in pats:
                t = pat.sub(lambda m, ru=ru: m.group(1) + m.group(2) + ru + m.group(2), t)
        t = t.replace("description={`Use ${", "description={`${").replace(
            "} + ENTER to send message and ENTER for newline.`}", "} + Enter — отправить, Enter — новая строка.`}")
        if t != o:
            f.write_text(t, encoding="utf-8")
            total += 1
    # Третий словарь: любые оставшиеся английские строки в кавычках и в тексте JSX
    pairs3 = []
    for line in (WEB / "ru3.tsv").read_text(encoding="utf-8").splitlines():
        if "\t" in line:
            en, ru = line.split("\t", 1)
            pairs3.append((en.strip(), ru))
    pairs3.sort(key=lambda x: -len(x[0]))
    comp3 = []
    for en, ru in pairs3:
        words = r"\s+".join(re.escape(w) for w in en.split())
        comp3.append((en.split()[0], ru, [
            re.compile(r"(>)(\s*)" + words + r"(\s*)(?=[<{])"),
            re.compile(r"(')()" + words + r"()(?=')"),
            re.compile(r'(")()' + words + r'()(?=")'),
            re.compile(r"(`)()" + words + r"()(?=`)"),
        ]))
    for f in (src / "src").rglob("*.tsx"):
        t = f.read_text(encoding="utf-8")
        o = t
        for first, ru, pats in comp3:
            if first not in t:
                continue
            for i, pat in enumerate(pats):
                r = ru.replace("'", "’") if i == 1 else ru.replace('"', "»") if i == 2 else ru
                t = pat.sub(lambda m, r=r: m.group(1) + m.group(2) + r + m.group(3), t)
        if t != o:
            f.write_text(t, encoding="utf-8")
            total += 1
    print(f"Переведено строк интерфейса: {total}")
translate()

# Голосовые сообщения и видеокружки
shutil.copy(WEB / "src/MediaRecorderButtons.tsx", src / "src/app/features/room/MediaRecorderButtons.tsx")
sub("src/app/features/room/hooks/useUploadItemPicker.ts", "  return {\n    pickFile,", "  return {\n    handleFiles,\n    pickFile,")
ri = "src/app/features/room/RoomInput.tsx"
sub(ri, "const { pickFile, handlePaste, dropZoneVisible } = useUploadItemPicker(",
        "const { handleFiles, pickFile, handlePaste, dropZoneVisible } = useUploadItemPicker(")
sub(ri, "import { FileDropDialog } from './FileDropDialog';",
        "import { FileDropDialog } from './FileDropDialog';\nimport { MediaRecorderButtons } from './MediaRecorderButtons';")
sub(ri, '<IconButton onClick={submit} variant="SurfaceVariant" size="300" radii="300">',
        '<MediaRecorderButtons onFile={(f) => handleFiles([f])} />\n              <IconButton onClick={submit} variant="SurfaceVariant" size="300" radii="300">')
# Мастерская стикеров из фото
shutil.copy(WEB / "src/StickerMaker.tsx", src / "src/app/features/room/StickerMaker.tsx")
sub(ri, "import { MediaRecorderButtons } from './MediaRecorderButtons';",
        "import { MediaRecorderButtons } from './MediaRecorderButtons';\nimport { StickerMaker } from './StickerMaker';")
sub(ri, "    const [uploadBoard, setUploadBoard] = useState(true);",
        "    const [uploadBoard, setUploadBoard] = useState(true);\n    const [stickerMaker, setStickerMaker] = useState(false);")
sub(ri, '<MediaRecorderButtons onFile={(f) => handleFiles([f])} />',
        '<IconButton onClick={() => setStickerMaker(true)} variant="SurfaceVariant" size="300" radii="300" title="Сделать стикер из фото" aria-label="Сделать стикер из фото">\n'
        '                <Icon src={Icons.Photo} />\n'
        '              </IconButton>\n'
        '              {stickerMaker && (\n'
        '                <StickerMaker baseUrl={ct.session.baseUrl} accessToken={ct.session.accessToken} userId={ct.session.userId} onClose={() => setStickerMaker(false)} onSend={sendSticker} />\n'
        '              )}\n'
        '              <MediaRecorderButtons onFile={(f) => handleFiles([f])} />')

# ИИ-помощник и YouTube в боковом меню «Главная»
shutil.copy(WEB / "src/SaturnApps.tsx", src / "src/app/pages/client/home/SaturnApps.tsx")
hp = "src/app/pages/client/home/Home.tsx"
sub(hp, "import { useHomeRooms } from './useHomeRooms';",
        "import { useHomeRooms } from './useHomeRooms';\nimport { SaturnAppsNav } from './SaturnApps';")
t = (src / hp).read_text(encoding="utf-8")
anchor = "              <NavItem variant=\"Background\" radii=\"400\" aria-selected={searchSelected}>"
if anchor in t:
    t = t.replace(anchor, "              <SaturnAppsNav />\n" + anchor, 1) if False else t
    (src / hp).write_text(t, encoding="utf-8")
else:
    problems.append("Home.tsx: не найдено место для ИИ и YouTube")

# «Удалить у себя» / «Удалить у всех» в меню сообщения
shutil.copy(WEB / "src/HiddenEvents.tsx", src / "src/app/features/room/HiddenEvents.tsx")
msg = "src/app/features/room/message/Message.tsx"
t = (src / msg).read_text(encoding="utf-8")
t = t.replace("import { useClient } from '../../../hooks/useClient';",
              "import { useClient } from '../../../hooks/useClient';\nimport { MessageHideItem } from '../HiddenEvents';", 1)
t = t.replace("{!redacted && canDelete && (\n",
              "<MessageHideItem eventId={event.event_id} onClose={closeMenu} />\n{!redacted && canDelete && (\n")
# пункт «Удалить» → «Удалить у всех», удаляет сразу, без окна с причиной
i = t.find("export const MessageDeleteItem")
j = t.find("export const MessageReportItem", i)
if i >= 0 and j > i:
    part = t[i:j].replace(">Удалить сообщение<", ">Удалить у всех<").replace("          Удалить\n", "          Удалить у всех\n")
    part = part.replace("onClick={() => setOpen(true)}", "onClick={() => {\n          deleteMessage(undefined);\n          onClose?.();\n        }}")
    part = part.replace("Reason{' '}", "Причина{' '}").replace("(optional)", "(необязательно)")
    part = part.replace("'Deleting...' : 'Delete'", "'Удаление…' : 'Удалить'")
    t = t[:i] + part + t[j:]
t = t.replace("'Pin Message'", "'Закрепить'").replace("'Unpin Message'", "'Открепить'")
t = t.replace("'Reporting...' : 'Report'", "'Отправка…' : 'Пожаловаться'")
if "MessageHideItem eventId" not in t or "MessageHideItem } from" not in t:
    problems.append("Message.tsx: не удалось добавить «Удалить у себя»")
(src / msg).write_text(t, encoding="utf-8")
rt = "src/app/features/room/RoomTimeline.tsx"
sub(rt, "import { useClient } from '../../hooks/useClient';",
        "import { useClient } from '../../hooks/useClient';\nimport { isHiddenEvent, useHiddenEvents } from './HiddenEvents';")
sub(rt, "  const ct = useClient();\n", "  const ct = useClient();\n  useHiddenEvents();\n")
sub(rt, "  const renderMatrixEvent = (event: MessageEventWithoutRoomId, item: number, collapse: boolean) => {\n",
        "  const renderMatrixEvent = (event: MessageEventWithoutRoomId, item: number, collapse: boolean) => {\n    if (isHiddenEvent(event.event_id)) return null;\n")

# ===== Главный экран как в привычных мессенджерах =====
shutil.copy(WEB / "src/ChatPreview.tsx", src / "src/app/features/room-nav/ChatPreview.tsx")
shutil.copy(WEB / "src/SaturnMobile.tsx", src / "src/app/pages/client/home/SaturnMobile.tsx")
rni = "src/app/features/room-nav/RoomNavItem.tsx"
t = (src / rni).read_text(encoding="utf-8")
ok = True
def rep(t, a, b, count=1):
    global ok
    if a not in t:
        ok = False
        return t
    return t.replace(a, b, count)
t = rep(t, "import { RoomAvatar, RoomIcon } from '../../components/room-avatar';",
        "import { RoomAvatar, RoomIcon } from '../../components/room-avatar';\nimport { ChatPreviewRows } from './ChatPreview';")
t = rep(t, "  unread?: boolean;\n};\nexport function RoomNavItem({",
        "  unread?: boolean;\n  latestEvent?: any;\n};\nexport function RoomNavItem({")
t = rep(t, "  notifications,\n  unread,\n}: RoomNavItemProps) {",
        "  notifications,\n  unread,\n  latestEvent,\n}: RoomNavItemProps) {")
t = rep(t, "      highlight={unreadOrNotification}\n      aria-selected={selected}",
        "      highlight={unreadOrNotification}\n      className={latestEvent !== undefined || showAvatar ? 'saturn-chat-item' : undefined}\n      aria-selected={selected}")
i = t.find("<NavItemContent>", t.find("export function RoomNavItem("))
j = t.find('<Avatar size="200" radii="400">', i)
if j > 0:
    t = t[:j] + '<Avatar size="400" radii="Pill">' + t[j + len('<Avatar size="200" radii="400">'):]
else:
    ok = False
old_name = """            <Box as="span" grow="Yes">
              <Text
                priority={unreadOrNotification ? '500' : '300'}
                as="span"
                size="Inherit"
                truncate
              >
                {roomName}
              </Text>
            </Box>"""
t = rep(t, old_name, "            <ChatPreviewRows roomId={roomId} roomName={roomName} event={latestEvent} strong={!!unreadOrNotification} />")
(src / rni).write_text(t, encoding="utf-8")
if not ok:
    problems.append("RoomNavItem: часть правок для превью не применилась")

hm = "src/app/pages/client/home/Home.tsx"
sub(hm, "import { SaturnAppsNav } from './SaturnApps';",
        "import { SaturnAppsNav } from './SaturnApps';\nimport { SaturnHomeExtras, SaturnMenuItems } from './SaturnMobile';")
sub(hm, "                        unread={unreadRooms.has(roomId)}\n",
        "                        unread={unreadRooms.has(roomId)}\n                        latestEvent={roomToLatestEvent.get(roomId) ?? null}\n")
sub(hm, "            <Text size=\"H4\" truncate>\n              Главная\n            </Text>",
        "            <Text size=\"H3\" truncate style={{ color: '#7C4DFF', fontWeight: 800 }}>\n              Сатурн\n            </Text>")
sub(hm, "            Прочитано\n          </Text>\n        </MenuItem>\n",
        "            Прочитать все\n          </Text>\n        </MenuItem>\n        <SaturnMenuItems requestClose={requestClose} />\n")
sub(hm, "style={{ maxWidth: toRem(160), width: '100vw' }}", "style={{ maxWidth: toRem(230), width: '100vw' }}")
sub(hm, "      <HomeHeader />\n", "      <HomeHeader />\n      <SaturnHomeExtras />\n")
sub(hm, "estimateSize: () => 38,", "estimateSize: () => 72,")
t = (src / hm).read_text(encoding="utf-8")
t = t.replace("Array.from(rooms)", "Array.from(rooms).filter((r) => !(ct.roomToAlias.read.get(r) ?? '').startsWith('#saturn-statuses'))")
(src / hm).write_text(t, encoding="utf-8")
sub("src/app/pages/client/home/useHomeRooms.ts",
    "useOrphanRooms(ct, allRoomsAtom, mDirects, roomToParents)",
    "useOrphanRooms(ct, allRoomsAtom, mDirects.size >= 0 ? NO_DIRECTS : mDirects, roomToParents)")
sub("src/app/pages/client/home/useHomeRooms.ts",
    "export const useHomeRooms = () => {",
    "// Сатурн: личные чаты показываем вместе с группами, как в привычных мессенджерах\nconst NO_DIRECTS = new Set<string>();\nexport const useHomeRooms = () => {")
sn = "src/app/pages/client/SidebarNav.tsx"
sub(sn, "    <Sidebar>", "    <Sidebar className=\"saturn-sidebar\">")
# Сатурн: на компьютере слева только вкладки Чаты · Сообщества · Статус · Звонки и настройки, как в WhatsApp
t = (src / sn).read_text(encoding="utf-8")
a = t.find("      <SidebarContent")
b = t.find("      />\n    </Sidebar>")
if a > 0 and b > a:
    t = (t[:a] + "      <SaturnRail bottom={<><UnverifiedTab /><SettingsTab /></>} />\n" + t[b + len("      />\n"):])
    t = t.replace("import { CreateTab } from './sidebar/CreateTab';",
                  "import { CreateTab } from './sidebar/CreateTab';\nimport { SaturnRail } from './home/SaturnMobile';", 1)
    (src / sn).write_text(t, encoding="utf-8")
else:
    problems.append("SidebarNav: левая панель не заменена")
# ===== Голосовые и кружки как в привычных мессенджерах =====
shutil.copy(WEB / "src/SaturnMedia.tsx", src / "src/app/components/message/SaturnMedia.tsx")
sub("src/app/features/room/hooks/useSendMessage.ts", "const useSendLocalMessage = () => {", "export const useSendLocalMessage = () => {")
mtr = "src/app/components/message/MsgTypeRenderers.tsx"
t = (src / mtr).read_text(encoding="utf-8")
k = t.find("\nimport ")
t = t[:k] + "\nimport { CircleVideo, VoiceMessage, isVoiceContent } from './SaturnMedia';" + t[k:]
t = t.replace("export function MAudio({ content, outlined }: MAudioProps) {\n",
              "export function MAudio({ content, outlined }: MAudioProps) {\n  if (isVoiceContent(content as any)) return <VoiceMessage content={content as any} />;\n", 1)
if "VoiceMessage content" not in t:
    problems.append("MsgTypeRenderers: голосовые не подключены")
(src / mtr).write_text(t, encoding="utf-8")

# ===== Экран чата: обои, плашка о шифровании, тема и экспорт, поле ввода =====
shutil.copy(WEB / "src/ChatTheme.tsx", src / "src/app/features/room/ChatTheme.tsx")
rv = "src/app/features/room/RoomView.tsx"
t = (src / rv).read_text(encoding="utf-8")
t = t.replace("import { RoomInput } from './RoomInput';", "import { RoomInput } from './RoomInput';\nimport { useChatThemeStyle } from './ChatTheme';", 1)
t = t.replace("  return (\n    <Page ref={roomViewRef}>",
              "  const saturnWall = useChatThemeStyle();\n  return (\n    <Page ref={roomViewRef} className=\"saturn-room\" style={saturnWall}>", 1)
t = t.replace("<RoomInput editor={editor} fileDropContainerRef={roomViewRef} ref={roomInputRef} />",
              "<div className=\"saturn-composer\"><RoomInput editor={editor} fileDropContainerRef={roomViewRef} ref={roomInputRef} /></div>", 1)
if "useChatThemeStyle()" not in t or "import { useChatThemeStyle }" not in t:
    problems.append("RoomView: обои не подключены")
(src / rv).write_text(t, encoding="utf-8")
ri2 = "src/app/components/room-intro/RoomIntro.tsx"
sub(ri2, "    <Box direction=\"Column\" grow=\"Yes\" gap=\"500\" {...props} ref={ref}>",
         "    <Box direction=\"Column\" grow=\"Yes\" gap=\"500\" {...props} ref={ref}>\n      <EncryptionNotice />")
t = (src / ri2).read_text(encoding="utf-8")
k = t.find("\nimport ")
t = t[:k] + "\nimport { EncryptionNotice } from '../../features/room/ChatTheme';" + t[k:]
(src / ri2).write_text(t, encoding="utf-8")
sub(ri, "                onClick={() => setToolbar(!toolbar)}", "                className=\"saturn-hide-mobile\"\n                onClick={() => setToolbar(!toolbar)}")
sub(ri, "                <Icon src={Icons.Photo} />\n              </IconButton>\n              {stickerMaker && (",
        "                <Icon src={Icons.Star} />\n              </IconButton>\n              <IconButton onClick={() => pickFile('image/*,video/*')} variant=\"SurfaceVariant\" size=\"300\" radii=\"300\" title=\"Фото или видео\" aria-label=\"Фото или видео\">\n                <Icon src={Icons.Photo} />\n              </IconButton>\n              {stickerMaker && (")
sub(ri, '<IconButton onClick={submit} variant="SurfaceVariant" size="300" radii="300">',
        '<IconButton onClick={submit} variant="Primary" fill="Solid" size="400" radii="Pill" className="saturn-send" aria-label="Отправить">')

css = (WEB / "src/saturn.css").read_text(encoding="utf-8")
import urllib.parse as _up
_ic = (WEB / "icon.svg").read_text(encoding="utf-8")
_inner = _ic[_ic.index(">") + 1:_ic.rindex("</svg>")]
_wm = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'><g opacity='0.13'>" + _inner.replace('"', "'") + "</g></svg>"
css += (".saturn-home-bg{background:linear-gradient(180deg,#ffffff 0%,#f6f2ff 60%,#efe8ff 100%)!important}"
        ".saturn-home-bg header{background:transparent!important}"
        ".saturn-home-art{flex:1;min-height:260px;margin:12px 0 90px;background:url(\"data:image/svg+xml," + _up.quote(_wm) + "\") center/220px no-repeat}")
idx2 = src / "index.html"
idx2.write_text(idx2.read_text(encoding="utf-8").replace("</head>", "<style>" + css + "</style>\n</head>", 1), encoding="utf-8")

# Приветственный экран: значок Сатурна большой и бледный — за текстом, а не над ним
wpp = "src/app/pages/client/WelcomePage.tsx"
sub(wpp, 'icon={<img width="70" height="70" src={CinnySVG} alt="Сатурн" />}', 'icon={<span />}')
sub(wpp, "        <PageHeroSection>", """        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <img src={CinnySVG} alt="" aria-hidden style={{ position: 'absolute', width: 360, height: 360, opacity: 0.14, pointerEvents: 'none', borderRadius: 80 }} />
        <PageHeroSection style={{ position: 'relative' }}>""")
sub(wpp, "        </PageHeroSection>", "        </PageHeroSection>\n        </div>")

# Меню сообщения открывается и обычным нажатием на сообщение (как в Telegram), не только правой кнопкой
t = (src / msg).read_text(encoding="utf-8")
t = t.replace("    const handleOpenMenu: MouseEventHandler<HTMLButtonElement> = (evt) => {",
    """    const saturnClick: MouseEventHandler<HTMLDivElement> = (evt) => {
      const el = evt.target as HTMLElement;
      if (el.closest('a,button,img,video,audio,input,textarea,[role="button"],[role="menu"],[data-mx-spoiler]')) return;
      handleContextMenu(evt);
    };
    const handleOpenMenu: MouseEventHandler<HTMLButtonElement> = (evt) => {""")
n1 = t.count("saturnClick: MouseEventHandler")
t = t.replace("""          <Box direction="Column" alignSelf="Start" style={{ maxWidth: '100%' }}>
            {children}""", """          <Box direction="Column" alignSelf="Start" style={{ maxWidth: '100%', cursor: 'pointer' }} onClick={saturnClick}>
            {children}""", 1)
t = t.replace("<div onContextMenu={handleContextMenu}>{children}</div>", "<div onContextMenu={handleContextMenu} onClick={saturnClick}>{children}</div>", 1)
if n1 != 2 or t.count("onClick={saturnClick}") != 2:
    problems.append("Message.tsx: меню по нажатию не подключено")
(src / msg).write_text(t, encoding="utf-8")

# «Удалить чат» (у всех — для админа, у себя — для всех) рядом с «Покинуть чат»
rni = "src/app/features/room-nav/RoomNavItem.tsx"
shutil.copy(WEB / "src/DeleteChat.tsx", src / "src/app/features/room-nav/DeleteChat.tsx")
t = (src / rni).read_text(encoding="utf-8")
a = t.find("<LeaveRoomPrompt")
b = t.find("          </UseStateProvider>\n", a)
if a > 0 and b > a:
    t = t[:b + len("          </UseStateProvider>\n")] + "          <DeleteChatMenuItem roomId={roomId} requestClose={requestClose} />\n" + t[b + len("          </UseStateProvider>\n"):]
    t = t.replace("import { LeaveRoomPrompt } from '../../components/leave-room-prompt';",
                  "import { LeaveRoomPrompt } from '../../components/leave-room-prompt';\nimport { DeleteChatMenuItem } from './DeleteChat';", 1)
    (src / rni).write_text(t, encoding="utf-8")
else:
    problems.append("RoomNavItem: «Удалить чат» не добавлен")

# Начало чата по-русски; «Пригласить участника» только в группах
ri3 = "src/app/components/room-intro/RoomIntro.tsx"
sub(ri3, "'This is the beginning of conversation.'", "'Начало переписки.'")
sub(ri3, "              {'Created by '}\n              <b>@{creatorName}</b>\n              {` on ${timeDayMonthYear(ts)} ${timeHourMinute(ts, hour24Clock)}`}",
         "              {'Создал(а) '}\n              <b>{creatorName}</b>\n              {` · ${timeDayMonthYear(ts)} ${timeHourMinute(ts, hour24Clock)}`}")
sub(ri3, "          <Button onClick={() => setInvitePrompt(true)} variant=\"Secondary\" size=\"300\" radii=\"300\">\n            <Text size=\"B300\">Пригласить участника</Text>\n          </Button>",
         "          {!ct.directRooms.read.has(roomId) && (\n          <Button onClick={() => setInvitePrompt(true)} variant=\"Secondary\" size=\"300\" radii=\"300\">\n            <Text size=\"B300\">Пригласить участника</Text>\n          </Button>\n          )}")
# Аватар в сообщениях: цветной круг с первой буквой имени вместо серого человечка
sub(msg, "          alt={displayName}\n          renderFallback={() => <Icon size=\"200\" src={Icons.User} filled />}",
         "          alt={displayName}\n          renderFallback={() => <Text size=\"H6\" style={{ fontWeight: 700 }}>{(displayName || userId.slice(1)).trim().charAt(0).toUpperCase()}</Text>}")
sub(msg, "        className={css.MessageAvatar}\n        as=\"button\"\n        size=\"300\"",
         "        className={css.MessageAvatar}\n        as=\"button\"\n        size=\"300\"\n        radii=\"Pill\"")

# Оставшиеся английские фразы, собранные из кусочков
sub("src/app/features/search/Search.tsx",
    "Тип <b>#</b> for rooms, <b>@</b> for DMs and <b>*</b> for spaces. Hotkey:{' '}",
    "Введите <b>#</b> — чаты, <b>@</b> — люди, <b>*</b> — сообщества. Быстрый поиск:{' '}", False)
sub("src/app/pages/client/ClientNonUIFeatures.tsx", "body: `You have ${count} new invitation request.`",
    "body: `Новых приглашений: ${count}`", False)
sub("src/app/components/message/Time.tsx", "time = `Yesterday ${formattedTime}`;", "time = `Вчера ${formattedTime}`;", False)
sub("src/app/features/settings/devices/Verification.tsx",
    "<b>{learnMore ? 'Свернуть' : 'Learn More'}</b>", "<b>{learnMore ? 'Свернуть' : 'Подробнее'}</b>", False)
ev = src / "src/app/features/common-settings/activity/Events.tsx"
if ev.exists():
    t = ev.read_text(encoding="utf-8")
    for a, b in [("'public'", "'открытый'"), ("'invite only'", "'только по приглашению'"),
                 ("'space members or knock'", "'участники сообщества или по запросу'"),
                 ("'space members'", "'участники сообщества'"), ("'after invite'", "'после приглашения'"),
                 ("'after join'", "'после входа'"), ("'all messages'", "'все сообщения'"),
                 ("<>upgraded this room{", "<>обновил(а) чат{"),
                 ("{removed ? 'removed' : 'added'}", "{removed ? 'убрал(а)' : 'добавил(а)'}"),
                 ("{removed ? 'from' : 'to'} the space", "{removed ? 'из сообщества' : 'в сообщество'}"),
                 ("'unlinked this room from' : 'linked this room to'", "'отвязал(а) чат от' : 'привязал(а) чат к'"),
                 ("<>removed a message{reason ? ` (reason: ${reason})` : ''}</>", "<>удалил(а) сообщение{reason ? ` (причина: ${reason})` : ''}</>"),
                 ("{!prevAvatar ? 'set' : 'changed'} their profile picture", "{!prevAvatar ? 'установил(а)' : 'сменил(а)'} аватар"),
                 ("<>invited {", "<>пригласил(а) {"), ("<>banned {", "<>заблокировал(а) {"),
                 ("<>unbanned {", "<>разблокировал(а) {"), ("<>revoked invitation of {", "<>отозвал(а) приглашение {"),
                 ("<>declined join request of {", "<>отклонил(а) запрос {"), ("<>kicked {", "<>исключил(а) {"),
                 ("<>reacted with {", "<>отреагировал(а) {"), ("'default')} to{' '}", "'по умолчанию')} →{' '}"),
                 ("?? 'default')}", "?? 'по умолчанию')}")]:
        t = t.replace(a, b)
    ev.write_text(t, encoding="utf-8")

for f_, a_, b_ in [
    ("src/app/components/editor/Toolbar.tsx", "{`Exit ${KeySymbol.Hyper}`}", "{`Выход ${KeySymbol.Hyper}`}"),
    ("src/app/features/common-settings/activity/Events.tsx", "'Включено' : 'Disabled'", "'Включено' : 'Выключено'"),
    ("src/app/pages/auth/SSOLogin.tsx", "`Continue with ${name}`", "`Войти через ${name}`"),
    ("src/app/pages/auth/AuthRoot.tsx", "Failed to connect. Homeserver configuration found with ${autoDiscoveryError.host} appears unusable.",
        "Не удалось подключиться: настройки сервера ${autoDiscoveryError.host} не работают."),
    ("src/app/pages/client/ClientRoot.tsx", "Failed to load. ${initState.error.message}", "Не удалось загрузить: ${initState.error.message}"),
    ("src/app/components/RoomNotificationSwitcher.tsx", "[RoomNotificationMode.Unset]: 'Default',", "[RoomNotificationMode.Unset]: 'По умолчанию',"),
    ("src/app/features/common-settings/developer-tools/DevelopTools.tsx", ": 'Default'}", ": 'По умолчанию'}"),
    ("src/app/features/settings/general/General.tsx", ": 'Custom';", ": 'Свой';"),
]:
    sub(f_, a_, b_, False)

# Галочки у своих сообщений: ✓ отправлено, ✓✓ прочитано
shutil.copy(WEB / "src/SaturnTicks.tsx", src / "src/app/features/room/message/SaturnTicks.tsx")
t = (src / msg).read_text(encoding="utf-8")
old_t = """          time={
            <Time
              ts={event.origin_server_ts}
              compact={messageLayout === MessageLayout.Compact}
              hour24Clock={hour24Clock}
              dateFormatString={dateFormatString}
            />
          }"""
if old_t in t:
    t = t.replace(old_t, """          time={
            <>
            <Time
              ts={event.origin_server_ts}
              compact={messageLayout === MessageLayout.Compact}
              hour24Clock={hour24Clock}
              dateFormatString={dateFormatString}
            />
            {senderId === ct.session.userId && (
              <SaturnTicks roomId={roomId} ts={event.origin_server_ts} threadId={threadId} />
            )}
            </>
          }""", 1)
    k = t.find("\nimport ")
    t = t[:k] + "\nimport { SaturnTicks } from './SaturnTicks';" + t[k:]
    (src / msg).write_text(t, encoding="utf-8")
else:
    problems.append("Message.tsx: галочки не добавлены")

# Кто в сети: зелёная точка в списке чатов и «в сети» в шапке личного чата
shutil.copy(WEB / "src/SaturnPresence.tsx", src / "src/app/components/SaturnPresence.tsx")
rni2 = src / "src/app/features/room-nav/RoomNavItem.tsx"
t = rni2.read_text(encoding="utf-8")
a = t.find('            <Avatar size="400" radii="Pill">')
b = t.find("            </Avatar>", a)
if a > 0 and b > a:
    t = (t[:a] + "            <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>\n" + t[a:b]
         + "            </Avatar>\n            <OnlineDot roomId={roomId} />\n            </span>" + t[b + len("            </Avatar>"):])
    t = t.replace("import { DeleteChatMenuItem } from './DeleteChat';",
                  "import { DeleteChatMenuItem } from './DeleteChat';\nimport { OnlineDot } from '../../components/SaturnPresence';", 1)
    rni2.write_text(t, encoding="utf-8")
else:
    problems.append("RoomNavItem: точка «в сети» не добавлена")
rvh2 = src / "src/app/features/room/RoomViewHeader.tsx"
t = rvh2.read_text(encoding="utf-8")
o = "              <RoomAccessIndicator roomId={roomId} />\n            </Box>\n"
if o in t:
    t = t.replace(o, o + "            <PresenceLine roomId={roomId} />\n", 1)
    k = t.find("\nimport ")
    t = t[:k] + "\nimport { PresenceLine } from '../../components/SaturnPresence';" + t[k:]
    rvh2.write_text(t, encoding="utf-8")
else:
    problems.append("RoomViewHeader: «в сети» не добавлено")

# ===== Главный экран: без «Войти по адресу», «Новая группа», светлый фон с Сатурном =====
t = (src / hm).read_text(encoding="utf-8")
a = t.find("              <UseStateProvider initial={false}>", t.find("<PageNav"))
b = t.find("              </UseStateProvider>", a)
if a > 0 and b > a and "Войти по адресу" in t[a:b]:
    t = t[:a] + t[b + len("              </UseStateProvider>\n"):]
else:
    problems.append("Home: не удалось убрать «Войти по адресу»")
i = t.find("<PageNav")
j = t.find("                          Создать чат", i)
if j > 0:
    t = t[:j] + "                          Новая группа" + t[j + len("                          Создать чат"):]
    k = t.rfind("              <NavItem variant=\"Background\" radii=\"400\" aria-selected={createRoomSelected}>", 0, j)
    t = (t[:k] + """              <NavItem variant="Background" radii="400">
                <NavButton onClick={() => window.dispatchEvent(new CustomEvent('saturn-open', { detail: 'newchat' }))}>
                  <NavItemContent>
                    <Box as="span" grow="Yes" alignItems="Center" gap="200">
                      <Avatar size="200" radii="400">
                        <Icon src={Icons.Message} size="100" />
                      </Avatar>
                      <Box as="span" grow="Yes">
                        <Text as="span" size="Inherit" truncate>
                          Новый чат
                        </Text>
                      </Box>
                    </Box>
                  </NavItemContent>
                </NavButton>
              </NavItem>
""" + t[k:])

t = t.replace("    <PageNav>\n", "    <PageNav className=\"saturn-home-bg\">\n", 1)
t = t.replace("        <PageNavContent scrollRef={scrollRef}>", "        <PageNavContent scrollRef={scrollRef} transparent>", 1)
t = t.replace("        </PageNavContent>\n", "          <div className=\"saturn-home-art\" />\n        </PageNavContent>\n", 1)
t = t.replace("style={{ color: '#7C4DFF', fontWeight: 800 }}", "style={{ color: 'var(--saturn-accent, #7C4DFF)', fontWeight: 800 }}")
(src / hm).write_text(t, encoding="utf-8")
pg = "src/app/components/page/Page.tsx"
sub(pg, "export function PageNav({ size, children }: ClientDrawerLayoutProps & css.PageNavVariants) {",
        "export function PageNav({ size, children, className }: ClientDrawerLayoutProps & css.PageNavVariants & { className?: string }) {")
sub(pg, "      className={css.PageNav({ size })}", "      className={classNames(css.PageNav({ size }), className)}")
sub(pg, "  scrollRef,\n  children,\n}: {\n  children: ReactNode;",
        "  scrollRef,\n  children,\n  transparent,\n}: {\n  transparent?: boolean;\n  children: ReactNode;")
sub(pg, "        hideTrack\n        visibility=\"Hover\"\n      >",
        "        hideTrack\n        visibility=\"Hover\"\n        style={transparent ? { background: 'transparent' } : undefined}\n      >")

# «Очистить историю» в меню чата
shutil.copy(WEB / "src/ClearHistory.tsx", src / "src/app/features/room/ClearHistory.tsx")
rvh = "src/app/features/room/RoomViewHeader.tsx"
sub(rvh, "import { ThreadsMenu } from './threads-menu';",
         "import { ThreadsMenu } from './threads-menu';\nimport { ClearHistoryMenuItem } from './ClearHistory';")
t = (src / rvh).read_text(encoding="utf-8")
anchor = "        <UseStateProvider initial={false}>\n          {(promptLeave, setPromptLeave) => ("
if anchor in t:
    t = t.replace(anchor, "        <ClearHistoryMenuItem requestClose={requestClose} />\n" + anchor, 1)
    (src / rvh).write_text(t, encoding="utf-8")
else:
    problems.append("RoomViewHeader: не найдено место для «Очистить историю»")
sub(rvh, "import { ClearHistoryMenuItem } from './ClearHistory';",
         "import { ClearHistoryMenuItem } from './ClearHistory';\nimport { ChatThemeMenuItem, ExportChatMenuItem } from './ChatTheme';")
sub(rvh, "        <ClearHistoryMenuItem requestClose={requestClose} />\n",
         "        <ChatThemeMenuItem requestClose={requestClose} />\n        <ExportChatMenuItem requestClose={requestClose} />\n        <ClearHistoryMenuItem requestClose={requestClose} />\n")

# кружки показываем круглыми
sub("src/app/components/message/content/VideoContent.tsx",
    "<Box className={classNames(css.RelativeBase, className)} {...props} ref={ref}>",
    "<Box className={classNames(css.RelativeBase, className, body.startsWith('Кружок') && 'saturn-circle')} {...props} ref={ref}>")
sub_once("src/app/components/message/MsgTypeRenderers.tsx",
    "  return (\n    <Attachment outlined={outlined}>\n      <AttachmentHeader>\n        <FileHeader\n          body={filename}\n          mimeType={safeMimeType}",
    "  if (filename.startsWith('Кружок') || (content as any)['ru.saturn.circle']) {\n"
    "    return <CircleVideo content={content as any} />;\n"
    "  }\n\n"
    "  return (\n    <Attachment outlined={outlined}>\n      <AttachmentHeader>\n        <FileHeader\n          body={filename}\n          mimeType={safeMimeType}")
idx = src / "index.html"
idx.write_text(idx.read_text(encoding="utf-8").replace("</head>",
    "<style>.saturn-circle{width:100%;height:100%;border-radius:50%;overflow:hidden}"
    ".saturn-circle video{object-fit:cover!important;width:100%!important;height:100%!important}</style>\n</head>", 1), encoding="utf-8")

# Главная: без кнопок «Исходный код» и «Поддержать»; ссылка на версию ведёт
# на наш репозиторий (по AGPL исходники изменённой версии должны быть доступны)
wp = src / "src/app/pages/client/WelcomePage.tsx"
w = wp.read_text(encoding="utf-8")
w2 = re.sub(r'(\n\s*)<Box justifyContent="Center">.*?</Box>\s*</Box>(\s*</PageHero>)',
            r'\1<Text size="T300" align="Center" priority="300">Выберите чат слева или создайте новый</Text>\2',
            w, count=1, flags=re.S)
if w2 == w:
    problems.append("WelcomePage: кнопки не найдены")
w2 = w2.replace("https://github.com/cinnyapp/cinny/releases", "https://github.com/chex9253665799-beep/messenger")
wp.write_text(w2, encoding="utf-8")

# 4. Иконки и логотип
for f in (WEB / "icons").glob("android-chrome-*.png"):
    shutil.copy(f, src / "public/res/android" / f.name)
for f in (WEB / "icons").glob("apple-touch-icon-*.png"):
    shutil.copy(f, src / "public/res/apple" / f.name)
shutil.copy(WEB / "icons/favicon.ico", src / "public/favicon.ico")
shutil.copy(WEB / "icon.svg", src / "public/res/svg/cinny.svg")
# значок вкладки при непрочитанных: тот же Сатурн с точкой, а не чужой чёрный значок
_svg = (WEB / "icon.svg").read_text(encoding="utf-8")
_end = _svg.rindex("</svg>")
for _name, _col in (("cinny-unread.svg", "#ffffff"), ("cinny-highlight.svg", "#ff3b30")):
    (src / "public/res/svg" / _name).write_text(
        _svg[:_end] + f'<circle cx="420" cy="92" r="88" fill="{_col}" stroke="#7C4DFF" stroke-width="24"/>' + _svg[_end:],
        encoding="utf-8")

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
