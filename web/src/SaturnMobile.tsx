/*
Сатурн: мобильная оболочка главного экрана —
поиск, кнопка «новый чат», меню ⋮, нижние вкладки «Чаты · Статус · Сообщества · Звонки».
SPDX-License-Identifier: AGPL-3.0-only
*/
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { atom, useAtom, useSetAtom } from 'jotai';
import { Box, Icon, Icons, MenuItem, Text } from 'folds';
import { useClient } from '../../../hooks/useClient';
import {
  getDirectCreatePath,
  getDirectRoomPath,
  getHomePath,
  getHomeRoomPath,
  getInboxPath,
  getSpacePath,
} from '../../pathUtils';
import { useOpenCreateRoomModal } from '../../../state/hooks/createRoomModal';
import { useOpenCreateSpaceModal } from '../../../state/hooks/createSpaceModal';
import { useSpaces } from '../../../state/hooks/roomList';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { useDirectRooms } from '../direct/useDirectRooms';
import { useRoomHeroes } from '../../../hooks/storage/useRoomHeros';
import { useGetRoomName } from '../../../hooks/storage/useGetRoomName';
import { Settings, SettingsPages } from '../../../features/settings';
import { Modal500 } from '../../../components/Modal500';
import { searchModalAtom } from '../../../state/searchModal';
import { AppearancePanel } from '../../../features/room/ChatTheme';
import { OnlineDot, roomsWithPeer } from '../../../components/SaturnPresence';
import { postJoin } from 'neurone/lib/api/matrix/client/v3/rooms';
import { parseMatrixResp } from 'neurone/lib/matrix-request';
import { useInviteRooms } from '../../../hooks/storage/useInviteRooms';
import { addRoomIdToMDirect, getUserDirectRooms } from '../../../utils/matrix';
import { deleteInviteRooms } from '../../../../client/syncWriter/utils';

const PURPLE = 'var(--saturn-accent, #7C4DFF)';
type PanelId = 'status' | 'communities' | 'calls' | 'newchat';
// какая вкладка открыта — общая для нижних вкладок (телефон) и левой панели (компьютер)
export const saturnTabAtom = atom<PanelId | undefined>(undefined);

export const saturnOpen = (what: string) =>
  window.dispatchEvent(new CustomEvent('saturn-open', { detail: what }));

/* ---------- пункты меню ⋮ ---------- */
export function SaturnMenuItems({ requestClose }: { requestClose: () => void }) {
  const navigate = useNavigate();
  const openCreateRoom = useOpenCreateRoomModal();
  const item = (label: string, icon: unknown, onClick: () => void) => (
    <MenuItem
      size="300"
      radii="300"
      after={<Icon size="100" src={icon as never} />}
      onClick={() => {
        requestClose();
        onClick();
      }}
    >
      <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
        {label}
      </Text>
    </MenuItem>
  );
  return (
    <>
      {item('Новый чат', Icons.Message, () => saturnOpen('newchat'))}
      {item('Новая группа', Icons.HashPlus, () => openCreateRoom())}
      {item('Связанные устройства', Icons.Monitor, () => saturnOpen('devices'))}
      {item('Уведомления', Icons.Bell, () => navigate(getInboxPath()))}
      {item('Оформление', Icons.Photo, () => saturnOpen('appearance'))}
      {item('Настройки', Icons.Setting, () => saturnOpen('settings'))}
    </>
  );
}

/* ---------- общий каркас окна ---------- */
function Panel({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="saturn-panel">
      <div className="saturn-panel-head">
        <button type="button" className="saturn-back" onClick={onClose} aria-label="Назад">
          ←
        </button>
        <div style={{ fontSize: 20, fontWeight: 700 }}>{title}</div>
      </div>
      <div className="saturn-panel-body">{children}</div>
    </div>
  );
}

const initials = (s: string) => (s.replace(/^[@#!]/, '').trim()[0] ?? '?').toUpperCase();
const COLORS = ['#7C4DFF', '#E05BD0', '#FF9A4D', '#2FB5A4', '#4D8BFF', '#E5484D'];
const colorFor = (s: string) => COLORS[Math.abs([...s].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % COLORS.length];

function Letter({ name, size = 48, ring }: { name: string; size?: number; ring?: boolean }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: colorFor(name),
        color: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: size / 2.4,
        flexShrink: 0,
        boxShadow: ring ? `0 0 0 3px #fff, 0 0 0 5px ${PURPLE}` : undefined,
      }}
    >
      {initials(name)}
    </div>
  );
}

/* ---------- Сообщества ---------- */
function CommunitiesPanel({ onClose }: { onClose: () => void }) {
  const ct = useClient();
  const navigate = useNavigate();
  const spaces = useSpaces(ct, allRoomsAtom);
  const getName = useGetRoomName(useRoomHeroes());
  const openCreateSpace = useOpenCreateSpaceModal();
  return (
    <Panel title="Сообщества" onClose={onClose}>
      <button type="button" className="saturn-row" onClick={() => openCreateSpace()}>
        <div className="saturn-icon-circle">
          <Icon src={Icons.SpacePlus} />
        </div>
        <div>
          <div className="saturn-row-title">Новое сообщество</div>
          <div className="saturn-row-sub">Объедините несколько групп — например, «Офис» и его чаты</div>
        </div>
      </button>
      <div className="saturn-section">Ваши сообщества</div>
      {spaces.length === 0 && <div className="saturn-empty">Пока нет сообществ</div>}
      {spaces.map((id: string) => {
        const name = getName(id) ?? 'Сообщество';
        return (
          <button type="button" key={id} className="saturn-row" onClick={() => navigate(getSpacePath(ct.roomToAlias.read.get(id) ?? id))}>
            <Letter name={name} />
            <div className="saturn-row-title">{name}</div>
          </button>
        );
      })}
    </Panel>
  );
}

/* ---------- Звонки ---------- */
function CallsPanel({ onClose }: { onClose: () => void }) {
  const ct = useClient();
  const navigate = useNavigate();
  const dms = useDirectRooms();
  const getName = useGetRoomName(useRoomHeroes());
  return (
    <Panel title="Звонки" onClose={onClose}>
      <div className="saturn-note">
        Аудио- и видеозвонки включатся после переноса «Сатурна» на свой сервер (VPS или офисный ПК).
        Пока можно открыть чат с человеком и записать голосовое или кружок.
      </div>
      <div className="saturn-section">Контакты</div>
      {dms.length === 0 && <div className="saturn-empty">Нет личных чатов</div>}
      {dms.map((id: string) => {
        const name = getName(id) ?? 'Контакт';
        return (
          <button type="button" key={id} className="saturn-row" onClick={() => navigate(getDirectRoomPath(ct.roomToAlias.read.get(id) ?? id))}>
            <Letter name={name} />
            <div className="saturn-row-title" style={{ flex: 1 }}>
              {name}
            </div>
            <Icon src={Icons.Phone} />
          </button>
        );
      })}
    </Panel>
  );
}

/* ---------- Статусы (24 часа) ---------- */
type StatusItem = { id: string; sender: string; ts: number; text?: string; mxc?: string };
type Who = { name: string };

function useApi() {
  const ct = useClient();
  const s = ct.session;
  const api = useCallback(
    async (method: string, path: string, body?: unknown, raw?: Blob, ctype?: string) => {
      const r = await fetch(`${s.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${s.accessToken}`,
          ...(raw ? { 'Content-Type': ctype ?? 'application/octet-stream' } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: raw ?? (body ? JSON.stringify(body) : undefined),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(data.error || String(r.status)), { status: r.status });
      return data;
    },
    [s]
  );
  return { api, session: s };
}

const STATUS_ALIAS = 'saturn-statuses';

async function statusRoom(api: ReturnType<typeof useApi>['api'], userId: string): Promise<string> {
  const server = userId.split(':').slice(1).join(':');
  const alias = `#${STATUS_ALIAS}:${server}`;
  let roomId: string | undefined;
  try {
    roomId = (await api('GET', `/_matrix/client/v3/directory/room/${encodeURIComponent(alias)}`)).room_id;
  } catch {
    const created = await api('POST', '/_matrix/client/v3/createRoom', {
      room_alias_name: STATUS_ALIAS,
      name: 'Статусы',
      topic: 'Статусы пользователей «Сатурна». Видны всем на сервере, показываются 24 часа.',
      preset: 'public_chat',
      visibility: 'private',
      creation_content: { 'm.federate': false },
      power_level_content_override: { events_default: 0 },
    });
    return created.room_id;
  }
  await api('POST', `/_matrix/client/v3/join/${encodeURIComponent(roomId!)}`, {});
  return roomId!;
}

function MediaImg({ mxc, style }: { mxc: string; style?: React.CSSProperties }) {
  const { session } = useApi();
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let url: string | undefined;
    const m = mxc.match(/^mxc:\/\/([^/]+)\/(.+)$/);
    if (!m) return undefined;
    fetch(`${session.baseUrl}/_matrix/client/v1/media/download/${m[1]}/${m[2]}`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    })
      .then((r) => r.blob())
      .then((b) => {
        url = URL.createObjectURL(b);
        setSrc(url);
      })
      .catch(() => undefined);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [mxc, session]);
  return src ? <img alt="" src={src} style={style} /> : <div style={{ ...style, background: '#222' }} />;
}

function StatusViewer({ items, who, onClose }: { items: StatusItem[]; who: Who; onClose: () => void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => (i + 1 < items.length ? setI(i + 1) : onClose()), 5000);
    return () => window.clearTimeout(t);
  }, [i, items.length, onClose]);
  const it = items[i];
  return (
    <div className="saturn-viewer" onClick={() => (i + 1 < items.length ? setI(i + 1) : onClose())} role="presentation">
      <div style={{ display: 'flex', gap: 4, padding: 10 }}>
        {items.map((x, k) => (
          <div key={x.id} style={{ flex: 1, height: 3, borderRadius: 2, background: k <= i ? '#fff' : 'rgba(255,255,255,.35)' }} />
        ))}
      </div>
      <div style={{ color: '#fff', padding: '0 14px', fontWeight: 700 }}>
        {who.name} · {new Date(it.ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
      </div>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
        {it.mxc ? (
          <MediaImg mxc={it.mxc} style={{ maxWidth: '100%', maxHeight: '80vh', borderRadius: 12 }} />
        ) : (
          <div style={{ color: '#fff', fontSize: 28, fontWeight: 700, textAlign: 'center', lineHeight: 1.3 }}>{it.text}</div>
        )}
      </div>
    </div>
  );
}

function StatusPanel({ onClose }: { onClose: () => void }) {
  const { api, session } = useApi();
  const [room, setRoom] = useState<string>();
  const [items, setItems] = useState<StatusItem[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const rid = room ?? (await statusRoom(api, session.userId));
      setRoom(rid);
      const res = await api('GET', `/_matrix/client/v3/rooms/${encodeURIComponent(rid)}/messages?dir=b&limit=200`);
      const since = Date.now() - 24 * 3600 * 1000;
      const list: StatusItem[] = (res.chunk ?? [])
        .filter((e: any) => e.type === 'm.room.message' && e.origin_server_ts > since && e.content?.msgtype)
        .map((e: any) => ({
          id: e.event_id,
          sender: e.sender,
          ts: e.origin_server_ts,
          text: e.content.msgtype === 'm.text' ? e.content.body : undefined,
          mxc: e.content.msgtype === 'm.image' ? e.content.url : undefined,
        }))
        .reverse();
      setItems(list);
      const senders = Array.from(new Set(list.map((x) => x.sender)));
      const nm: Record<string, string> = {};
      await Promise.all(
        senders.map(async (u) => {
          try {
            nm[u] = (await api('GET', `/_matrix/client/v3/profile/${encodeURIComponent(u)}`)).displayname || u.split(':')[0].slice(1);
          } catch {
            nm[u] = u.split(':')[0].slice(1);
          }
        })
      );
      setNames(nm);
    } catch (e) {
      setError('Не удалось загрузить статусы.');
    }
  }, [api, room, session.userId]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async (content: Record<string, unknown>) => {
    if (!room) return;
    setBusy(true);
    try {
      await api('PUT', `/_matrix/client/v3/rooms/${encodeURIComponent(room)}/send/m.room.message/st${Date.now()}`, content);
      await load();
    } catch {
      setError('Не удалось опубликовать статус.');
    } finally {
      setBusy(false);
    }
  };

  const addPhoto = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const up = await api('POST', `/_matrix/media/v3/upload?filename=${encodeURIComponent(f.name)}`, undefined, f, f.type);
      await send({ msgtype: 'm.image', body: 'Статус', url: up.content_uri, info: { mimetype: f.type, size: f.size } });
    } catch {
      setError('Не удалось загрузить фото.');
      setBusy(false);
    }
  };

  const addText = () => {
    const t = window.prompt('Текст статуса');
    if (t && t.trim()) send({ msgtype: 'm.text', body: t.trim() });
  };

  const bySender = new Map<string, StatusItem[]>();
  items.forEach((x) => bySender.set(x.sender, [...(bySender.get(x.sender) ?? []), x]));
  const mine = bySender.get(session.userId) ?? [];
  const others = Array.from(bySender.entries()).filter(([u]) => u !== session.userId);
  const fmt = (ts: number) => {
    const d = new Date(ts);
    const today = new Date().toDateString() === d.toDateString();
    return `${today ? 'Сегодня' : 'Вчера'}, ${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
  };
  const viewing = view ? bySender.get(view) : undefined;

  return (
    <Panel title="Статус" onClose={onClose}>
      <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => addPhoto(e.target.files?.[0])} />
      <button type="button" className="saturn-row" onClick={() => (mine.length ? setView(session.userId) : fileRef.current?.click())}>
        <div style={{ position: 'relative' }}>
          <Letter name={names[session.userId] ?? session.userId.slice(1)} ring={mine.length > 0} />
          <div className="saturn-plus">+</div>
        </div>
        <div>
          <div className="saturn-row-title">{mine.length ? 'Мой статус' : 'Добавить статус'}</div>
          <div className="saturn-row-sub">{mine.length ? fmt(mine[mine.length - 1].ts) : 'Фото или текст на 24 часа'}</div>
        </div>
      </button>
      {error && <div className="saturn-empty" style={{ color: '#e53935' }}>{error}</div>}
      {busy && <div className="saturn-empty">Публикую…</div>}
      <div className="saturn-section">Последние</div>
      {others.length === 0 && <div className="saturn-empty">Пока никто не публиковал статусы</div>}
      {others.map(([u, list]) => (
        <button type="button" key={u} className="saturn-row" onClick={() => setView(u)}>
          <Letter name={names[u] ?? u} ring />
          <div>
            <div className="saturn-row-title">{names[u] ?? u}</div>
            <div className="saturn-row-sub">{fmt(list[list.length - 1].ts)}</div>
          </div>
        </button>
      ))}
      <div className="saturn-note" style={{ marginTop: 16 }}>
        🔒 Статусы видят только пользователи вашего сервера «Сатурн».
      </div>
      <div className="saturn-fab-group">
        <button type="button" className="saturn-fab small" onClick={addText} aria-label="Текстовый статус">
          <Icon src={Icons.Pencil} />
        </button>
        <button type="button" className="saturn-fab" onClick={() => fileRef.current?.click()} aria-label="Фото-статус">
          <Icon src={Icons.Photo} />
        </button>
      </div>
      {viewing && view && <StatusViewer items={viewing} who={{ name: names[view] ?? view }} onClose={() => setView(undefined)} />}
    </Panel>
  );
}

/* ---------- свои иконки вкладок ---------- */
type TabIconProps = { on: boolean };
const stroke = (on: boolean) => (on ? 'var(--saturn-accent, #7C4DFF)' : 'currentColor');
function TabChats({ on }: TabIconProps) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.4c-.5.4-1.3 0-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z" fill={on ? 'var(--saturn-accent, #7C4DFF)' : 'none'} fillOpacity={on ? 0.18 : 0} stroke={stroke(on)} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M8 8.5h8M8 11.5h5" stroke={stroke(on)} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
function TabCommunities({ on }: TabIconProps) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8" r="3.2" stroke={stroke(on)} strokeWidth="1.8" fill={on ? 'var(--saturn-accent, #7C4DFF)' : 'none'} fillOpacity={on ? 0.18 : 0} />
      <circle cx="5.5" cy="10" r="2.3" stroke={stroke(on)} strokeWidth="1.6" />
      <circle cx="18.5" cy="10" r="2.3" stroke={stroke(on)} strokeWidth="1.6" />
      <path d="M6.5 19.5c.4-3 2.7-5 5.5-5s5.1 2 5.5 5M1.8 17.5c.3-1.9 1.7-3.2 3.6-3.4M22.2 17.5c-.3-1.9-1.7-3.2-3.6-3.4" stroke={stroke(on)} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
function TabStatus({ on }: TabIconProps) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke={stroke(on)} strokeWidth="1.8" strokeDasharray="4.6 2.4" strokeLinecap="round" />
      <circle cx="12" cy="12" r="4.6" fill={stroke(on)} />
      <ellipse cx="12" cy="12" rx="7.6" ry="2.2" transform="rotate(-25 12 12)" stroke={stroke(on)} strokeWidth="1.3" />
    </svg>
  );
}
function TabCalls({ on }: TabIconProps) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <path d="M6.6 3.5l2.3 2.6c.5.6.5 1.5 0 2.1L7.6 9.7c1.2 2.7 3.4 4.9 6.1 6.1l1.5-1.3c.6-.5 1.5-.5 2.1 0l2.6 2.3c.6.6.7 1.5.1 2.1l-1.2 1.4c-.8.9-2 1.2-3.1.8C9.6 19.4 4.6 14.4 2.9 8.3c-.4-1.1-.1-2.3.8-3.1l1.4-1.2c.6-.5 1.5-.5 2.1.1z" fill={on ? 'var(--saturn-accent, #7C4DFF)' : 'none'} fillOpacity={on ? 0.18 : 0} stroke={stroke(on)} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M15 3.5a6 6 0 0 1 5.5 5.5M15 7a2.6 2.6 0 0 1 2 2" stroke={stroke(on)} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const TABS = [
  { id: undefined, label: 'Чаты', icon: TabChats },
  { id: 'communities', label: 'Сообщества', icon: TabCommunities },
  { id: 'status', label: 'Статус', icon: TabStatus },
  { id: 'calls', label: 'Звонки', icon: TabCalls },
];

/* ---------- левая панель на компьютере, как в WhatsApp ---------- */
export function SaturnRail({ bottom }: { bottom?: React.ReactNode }) {
  const navigate = useNavigate();
  const [panel, setPanel] = useAtom(saturnTabAtom);
  return (
    <div className="saturn-rail">
      <div className="saturn-rail-top">
        {TABS.map((t) => {
          const on = panel === t.id;
          const TabIcon = t.icon;
          return (
            <button
              type="button"
              key={t.label}
              title={t.label}
              aria-label={t.label}
              className={on ? 'active' : ''}
              onClick={() => {
                setPanel(t.id as PanelId | undefined);
                if (!window.location.hash.startsWith('#/home')) navigate(getHomePath());
              }}
            >
              <TabIcon on={on} />
            </button>
          );
        })}
      </div>
      <div className="saturn-rail-bottom">
        <button type="button" title="Оформление" aria-label="Оформление" onClick={() => saturnOpen('appearance')}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5C21 6.4 17 3 12 3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            <circle cx="7.5" cy="11" r="1.3" fill="currentColor" />
            <circle cx="10" cy="7.3" r="1.3" fill="currentColor" />
            <circle cx="14.5" cy="7.3" r="1.3" fill="currentColor" />
          </svg>
        </button>
        <button type="button" title="Настройки" aria-label="Настройки" onClick={() => saturnOpen('settings')}>
          <Icon src={Icons.Setting} />
        </button>
        {bottom}
      </div>
    </div>
  );
}

/* ---------- «Новый чат»: список людей сервера, как контакты в WhatsApp ---------- */
type Person = { id: string; name: string };
export function NewChatPanel({ onClose }: { onClose: () => void }) {
  const ct = useClient();
  const navigate = useNavigate();
  const { api } = useApi();
  const me = ct.session.userId;
  const server = me.split(':').slice(1).join(':');
  const [people, setPeople] = useState<Person[]>();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string>();
  const [err, setErr] = useState<string>();

  useEffect(() => {
    (async () => {
      try {
        const rid = await statusRoom(api, me);
        const data = await api('GET', `/_matrix/client/v3/rooms/${encodeURIComponent(rid)}/joined_members`);
        const list: Person[] = Object.entries<any>(data.joined ?? {})
          .filter(([id]) => id !== me)
          .map(([id, v]) => ({ id, name: v?.display_name || id.slice(1).split(':')[0] }))
          .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
        setPeople(list);
      } catch {
        setPeople([]);
      }
    })();
  }, [api, me]);

  const open = async (uid: string) => {
    setErr(undefined);
    const existing = roomsWithPeer(ct, uid);
    if (existing.length > 0) {
      onClose();
      navigate(getHomeRoomPath(existing[0]));
      return;
    }
    setBusy(uid);
    try {
      await api('GET', `/_matrix/client/v3/profile/${encodeURIComponent(uid)}`);
    } catch {
      setBusy(undefined);
      setErr('Такого пользователя нет на сервере');
      return;
    }
    try {
      const r = await api('POST', '/_matrix/client/v3/createRoom', {
        is_direct: true,
        invite: [uid],
        preset: 'trusted_private_chat',
        creation_content: { 'm.federate': false },
        initial_state: [{ type: 'm.room.encryption', state_key: '', content: { algorithm: 'm.megolm.v1.aes-sha2' } }],
      });
      await addRoomIdToMDirect(ct, r.room_id, uid);
      onClose();
      navigate(getHomeRoomPath(r.room_id));
    } catch (e) {
      setErr(`Не удалось создать чат: ${e instanceof Error ? e.message : e}`);
    }
    setBusy(undefined);
  };

  const ql = q.trim().toLowerCase().replace(/^@/, '');
  const shown = (people ?? []).filter((p) => !ql || p.name.toLowerCase().includes(ql) || p.id.toLowerCase().includes(ql));
  const typedId = ql && !shown.length ? (ql.includes(':') ? `@${ql}` : `@${ql}:${server}`) : undefined;

  return (
    <Panel title="Новый чат" onClose={onClose}>
      <div style={{ padding: '0 8px 8px' }}>
        <input
          autoFocus
          className="saturn-search"
          style={{ cursor: 'text', outline: 'none' }}
          placeholder="Имя или логин…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <button type="button" className="saturn-row" onClick={() => { onClose(); saturnOpen('newgroup'); }}>
        <div className="saturn-icon-circle"><Icon src={Icons.Plus} /></div>
        <div className="saturn-row-title">Новая группа</div>
      </button>
      <div className="saturn-section">Люди в «Сатурне»</div>
      {people === undefined && <div className="saturn-empty">Загрузка…</div>}
      {people && !shown.length && !typedId && <div className="saturn-empty">Пока никого нет. Пригласите людей по ссылке-приглашению.</div>}
      {shown.map((p) => (
        <button type="button" key={p.id} className="saturn-row" disabled={!!busy} onClick={() => open(p.id)}>
          <span style={{ position: 'relative', display: 'inline-flex' }}>
            <Letter name={p.name} />
            <OnlineDot userId={p.id} />
          </span>
          <div>
            <div className="saturn-row-title">{p.name}</div>
            <div className="saturn-row-sub">{busy === p.id ? 'Создаём чат…' : p.id.slice(1).split(':')[0]}</div>
          </div>
        </button>
      ))}
      {typedId && (
        <button type="button" className="saturn-row" disabled={!!busy} onClick={() => open(typedId)}>
          <Letter name={ql} />
          <div>
            <div className="saturn-row-title">Написать «{ql}»</div>
            <div className="saturn-row-sub">{busy ? 'Создаём чат…' : 'по логину'}</div>
          </div>
        </button>
      )}
      {err && <div className="saturn-note" style={{ color: '#b3261e' }}>{err}</div>}
    </Panel>
  );
}

/* ---------- как в WhatsApp: если тебя добавили в чат или группу — он сразу появляется в списке ---------- */
const triedInvites = new Set<string>();
function AutoJoinInvites() {
  const ct = useClient();
  const { api } = useApi();
  useEffect(() => {
    statusRoom(api, ct.session.userId).catch(() => undefined);
  }, [api, ct]);
  const invites = useInviteRooms().value;
  useEffect(() => {
    (invites ?? []).forEach(async (inv) => {
      if (triedInvites.has(inv.roomId)) return;
      triedInvites.add(inv.roomId);
      try {
        const resp = await ct.requestAuthJSON(postJoin({ pathParams: { roomId: inv.roomId }, body: {} }));
        const [err] = await parseMatrixResp(resp);
        if (err) return;
        deleteInviteRooms(ct, [inv.roomId]);
        if (inv.isDirect && inv.senderId) await addRoomIdToMDirect(ct, inv.roomId, inv.senderId);
      } catch {
        /* попробуем при следующем запуске */
      }
    });
  }, [ct, invites]);
  return null;
}

/* ---------- главный экран: поиск, FAB, нижние вкладки ---------- */
export function SaturnHomeExtras() {
  const navigate = useNavigate();
  const openCreateRoom = useOpenCreateRoomModal();
  const setSearch = useSetAtom(searchModalAtom);
  const [panel, setPanel] = useAtom(saturnTabAtom);
  const [settings, setSettings] = useState<SettingsPages | undefined>();
  const [fabMenu, setFabMenu] = useState(false);
  const [appearance, setAppearance] = useState(false);

  useEffect(() => {
    document.body.classList.add('saturn-home');
    const onOpen = (e: Event) => {
      const what = (e as CustomEvent).detail;
      if (what === 'settings') setSettings(SettingsPages.GeneralPage);
      if (what === 'devices') setSettings(SettingsPages.DevicesPage);
      if (what === 'appearance') setAppearance(true);
      if (what === 'newchat') setPanel('newchat');
      if (what === 'newgroup') openCreateRoom();
    };
    window.addEventListener('saturn-open', onOpen);
    return () => {
      document.body.classList.remove('saturn-home');
      window.removeEventListener('saturn-open', onOpen);
    };
  }, []);

  return (
    <>
      <AutoJoinInvites />
      <div style={{ padding: '4px 12px 8px' }}>
        <button type="button" className="saturn-search" onClick={() => setSearch(true)}>
          <Icon size="100" src={Icons.Search} />
          <span>Поиск…</span>
        </button>
      </div>

      <div className="saturn-fab-group saturn-mobile-only" style={{ bottom: 84 }}>
        {fabMenu && (
          <div className="saturn-fab-menu">
            <button type="button" onClick={() => { setFabMenu(false); setPanel('newchat'); }}>
              Новый чат
            </button>
            <button type="button" onClick={() => { setFabMenu(false); openCreateRoom(); }}>
              Новая группа
            </button>
          </div>
        )}
        <button type="button" className="saturn-fab" onClick={() => setFabMenu(!fabMenu)} aria-label="Новый чат">
          <Icon src={fabMenu ? Icons.Cross : Icons.Plus} />
        </button>
      </div>

      <nav className="saturn-tabs saturn-mobile-only">
        {TABS.map((t) => {
          const on = panel === t.id;
          const TabIcon = t.icon;
          return (
            <button
              type="button"
              key={t.label}
              className={on ? 'active' : ''}
              onClick={() => {
                setFabMenu(false);
                setPanel(t.id as PanelId | undefined);
                if (!t.id) navigate(getHomePath());
              }}
            >
              <span className="pill">
                <TabIcon on={on} />
              </span>
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {panel === 'status' && <StatusPanel onClose={() => setPanel(undefined)} />}
      {panel === 'communities' && <CommunitiesPanel onClose={() => setPanel(undefined)} />}
      {panel === 'calls' && <CallsPanel onClose={() => setPanel(undefined)} />}
      {panel === 'newchat' && <NewChatPanel onClose={() => setPanel(undefined)} />}

      {settings !== undefined && (
        <Modal500 requestClose={() => setSettings(undefined)}>
          <Settings initialPage={settings} requestClose={() => setSettings(undefined)} />
        </Modal500>
      )}
      {appearance && <AppearancePanel onClose={() => setAppearance(false)} />}
    </>
  );
}
