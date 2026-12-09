/*
Сатурн: оформление — обои чатов (космос, галактика, небо, своё фото), цвет приложения,
плашка о шифровании и экспорт чата.
Всё хранится на этом устройстве (localStorage), на сервер не уходит.
SPDX-License-Identifier: AGPL-3.0-only
*/
import React, { useEffect, useRef, useState } from 'react';
import { Box, Icon, Icons, MenuItem, Text, color } from 'folds';
import { useClient } from '../../hooks/useClient';
import { useRoom } from '../../hooks/useRoom';

/* ================= рисунки для обоев (свои, в стиле «Сатурна») ================= */
const P = {
  planet: (x: number, y: number, r: number, a = -20) =>
    `<circle cx='${x}' cy='${y}' r='${r}'/><ellipse cx='${x}' cy='${y}' rx='${r * 1.9}' ry='${r * 0.5}' transform='rotate(${a} ${x} ${y})'/>`,
  star: (x: number, y: number, s = 1) =>
    `<path transform='translate(${x} ${y}) scale(${s})' d='M0 -9l2.6 5.6 6.2.8-4.5 4.3 1.1 6.1L0 4.9l-5.4 2.9 1.1-6.1-4.5-4.3 6.2-.8z'/>`,
  spark: (x: number, y: number, s = 1) =>
    `<path transform='translate(${x} ${y}) scale(${s})' d='M0 -8q1 7 8 8q-7 1-8 8q-1-7-8-8q7-1 8-8z'/>`,
  rocket: (x: number, y: number, a = 35) =>
    `<g transform='translate(${x} ${y}) rotate(${a})'><path d='M0 -22c8 8 10 20 8 30h-16c-2-10 0-22 8-30z'/><circle cy='-6' r='4'/><path d='M-8 4l-7 9h7M8 4l7 9h-7M-4 12q4 10 8 0'/></g>`,
  comet: (x: number, y: number) =>
    `<circle cx='${x}' cy='${y}' r='5'/><path d='M${x - 5} ${y - 2}l-24 -12M${x - 4} ${y + 3}l-26 -4M${x - 1} ${y + 5}l-20 4'/>`,
  ufo: (x: number, y: number) =>
    `<g transform='translate(${x} ${y})'><ellipse rx='18' ry='6'/><path d='M-9 -3q9-14 18 0'/><path d='M-8 8l-4 8M8 8l4 8M0 8v9'/></g>`,
  sat: (x: number, y: number) =>
    `<g transform='translate(${x} ${y}) rotate(-30)'><rect x='-5' y='-5' width='10' height='10'/><rect x='-22' y='-4' width='14' height='8'/><rect x='8' y='-4' width='14' height='8'/><path d='M0 -5v-7M-3 -14h6'/></g>`,
  moon: (x: number, y: number) => `<path d='M${x + 6} ${y - 12}a12 12 0 1 0 0 24a9 9 0 1 1 0-24z'/>`,
  plane: (x: number, y: number, a = -25) =>
    `<g transform='translate(${x} ${y}) rotate(${a})'><path d='M-20 0h34q6 0 6 3t-6 3h-34z'/><path d='M-2 0l-8-14h6l12 14M-2 6l-8 12h6l12-12M-18 0l-5-8h4l6 8'/></g>`,
  paper: (x: number, y: number) =>
    `<g transform='translate(${x} ${y})'><path d='M-16 4l32-14-10 22-7-7z M-1 5l5 13 3-6'/></g>`,
  cloud: (x: number, y: number) =>
    `<path d='M${x - 18} ${y + 8}h34a9 9 0 0 0 0-18a13 13 0 0 0-25-3a9 9 0 0 0-9 21z'/>`,
  balloon: (x: number, y: number) =>
    `<g transform='translate(${x} ${y})'><path d='M0 -18c10 0 14 8 12 15-2 6-8 10-12 14-4-4-10-8-12-14-2-7 2-15 12-15z'/><path d='M-4 11l-2 6h12l-2-6M-6 17h12v6h-12z'/></g>`,
  dot: (x: number, y: number, r = 1.6) => `<circle cx='${x}' cy='${y}' r='${r}' stroke='none' fill='currentColor'/>`,
};

const tile = (stroke: string, body: string, size = 240) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 240 240' color='${stroke}'><g fill='none' stroke='${stroke}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>${body}</g></svg>`
  )}")`;

const spaceBody =
  P.planet(42, 44, 13) + P.rocket(150, 40) + P.star(205, 100) + P.comet(105, 120) + P.ufo(48, 150) +
  P.sat(185, 175) + P.moon(120, 205) + P.spark(90, 30, 0.8) + P.spark(220, 225, 0.7) + P.star(20, 215, 0.7) +
  P.dot(130, 75) + P.dot(70, 95) + P.dot(225, 40) + P.dot(160, 140) + P.dot(30, 100) + P.dot(200, 135);
const skyBody =
  P.plane(60, 45) + P.cloud(175, 40) + P.paper(130, 110) + P.balloon(40, 150) + P.cloud(110, 200) +
  P.plane(195, 160, 15) + P.spark(215, 95, 0.7) + P.dot(90, 80) + P.dot(160, 225) + P.cloud(20, 90) + P.star(200, 215, 0.6);
const saturnBody =
  P.planet(40, 40, 12) + P.star(130, 30) + P.planet(190, 120, 9, 15) + P.spark(80, 110, 0.9) + P.rocket(60, 190, -30) +
  P.moon(150, 190) + P.dot(110, 70) + P.dot(220, 40) + P.dot(30, 120) + P.star(215, 215, 0.6) + P.comet(200, 70);
const galaxyStars =
  P.spark(40, 50, 0.9) + P.spark(180, 160, 0.7) + P.star(120, 40, 0.6) + P.planet(190, 60, 8) + P.rocket(70, 180, 40) +
  P.dot(20, 20, 1.2) + P.dot(90, 100, 1) + P.dot(150, 110, 1.4) + P.dot(215, 210, 1) + P.dot(60, 120, 0.9) +
  P.dot(130, 220, 1.3) + P.dot(230, 120, 0.8) + P.dot(10, 170, 1.1) + P.dot(100, 150, 0.8) + P.ufo(140, 190);

export type Wallpaper = { name: string; style: React.CSSProperties; dark?: boolean };

export const WALLPAPERS: Record<string, Wallpaper> = {
  space: {
    name: 'Космос',
    style: { backgroundColor: '#EFEAFB', backgroundImage: tile('#D8CCF4', spaceBody), backgroundSize: '240px 240px' },
  },
  galaxy: {
    name: 'Галактика',
    dark: true,
    style: {
      backgroundColor: '#0E0B2B',
      backgroundImage: `${tile('#5B4FB0', galaxyStars)}, radial-gradient(ellipse at 20% 10%, rgba(224,91,208,.35), transparent 55%), radial-gradient(ellipse at 85% 80%, rgba(77,139,255,.35), transparent 55%), linear-gradient(160deg,#1a1245,#0b0a24)`,
      backgroundSize: '240px 240px, cover, cover, cover',
      backgroundAttachment: 'scroll, fixed, fixed, fixed',
    },
  },
  nebula: {
    name: 'Туманность',
    dark: true,
    style: {
      backgroundColor: '#1b0f2e',
      backgroundImage: `${tile('#7d5fd6', P.dot(30, 30, 1.2) + P.dot(120, 80, 1) + P.dot(200, 30, 1.4) + P.dot(60, 160, 1) + P.dot(180, 200, 1.2) + P.spark(150, 140, 0.6) + P.star(40, 220, 0.5))}, radial-gradient(circle at 70% 30%, rgba(255,154,77,.35), transparent 50%), radial-gradient(circle at 25% 75%, rgba(124,77,255,.45), transparent 55%), linear-gradient(180deg,#24113f,#120a22)`,
      backgroundSize: '240px 240px, cover, cover, cover',
      backgroundAttachment: 'scroll, fixed, fixed, fixed',
    },
  },
  saturn: {
    name: 'Сатурн',
    style: { backgroundColor: '#F4EEE6', backgroundImage: tile('#E4D7C3', saturnBody), backgroundSize: '240px 240px' },
  },
  sky: {
    name: 'Небо',
    style: {
      backgroundColor: '#E6F2FC',
      backgroundImage: `${tile('#BFDDF5', skyBody)}, linear-gradient(180deg,#dff0ff,#f3f9ff)`,
      backgroundSize: '240px 240px, cover',
    },
  },
  mint: {
    name: 'Мята',
    style: { backgroundColor: '#E6F4EE', backgroundImage: tile('#C6E5D7', spaceBody), backgroundSize: '240px 240px' },
  },
  plain: { name: 'Без рисунка', style: {} },
};

/* ================= цвет приложения ================= */
export const ACCENTS: Record<string, { name: string; hex: string }> = {
  violet: { name: 'Фиолетовый', hex: '#7C4DFF' },
  blue: { name: 'Синий', hex: '#2F6BFF' },
  teal: { name: 'Бирюзовый', hex: '#0FA3A3' },
  green: { name: 'Зелёный', hex: '#1FA463' },
  orange: { name: 'Оранжевый', hex: '#F07A1F' },
  pink: { name: 'Розовый', hex: '#E0479E' },
  red: { name: 'Красный', hex: '#E5484D' },
  graphite: { name: 'Графит', hex: '#3D4250' },
};

const K_WALL = 'saturn-wallpaper';
const K_PHOTO = 'saturn-wallpaper-photo';
const K_DIM = 'saturn-wallpaper-dim';
const K_ACCENT = 'saturn-accent';
const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      window.alert('Не хватает места в памяти браузера — выберите фото поменьше.');
    }
  },
};

const hexToRgb = (h: string) => {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (h: string, w: string, t: number) => {
  const a = hexToRgb(h);
  const b = hexToRgb(w);
  return `#${a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, '0')).join('')}`;
};
const varName = (v: string) => v.replace(/^var\(/, '').replace(/\)$/, '').split(',')[0].trim();

export function applyAccent(hex?: string) {
  const c = hex || ls.get(K_ACCENT) || ACCENTS.violet.hex;
  const shades: Record<string, string> = {
    Main: c,
    MainHover: mix(c, '#000000', 0.08),
    MainActive: mix(c, '#000000', 0.15),
    MainLine: mix(c, '#000000', 0.22),
    OnMain: '#FFFFFF',
    Container: mix(c, '#FFFFFF', 0.84),
    ContainerHover: mix(c, '#FFFFFF', 0.78),
    ContainerActive: mix(c, '#FFFFFF', 0.72),
    ContainerLine: mix(c, '#FFFFFF', 0.64),
    OnContainer: mix(c, '#000000', 0.45),
  };
  const targets = [document.documentElement, document.body];
  try {
    const prim = (color as unknown as Record<string, Record<string, string>>).Primary;
    Object.entries(shades).forEach(([k, v]) => {
      if (prim?.[k]) targets.forEach((el) => el?.style.setProperty(varName(prim[k]), v));
    });
  } catch {
    /* тема не поддерживает переопределение — оставляем как есть */
  }
  targets.forEach((el) => el?.style.setProperty('--saturn-accent', c));
}

// применяем сохранённый цвет сразу при загрузке приложения
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => applyAccent());
  else applyAccent();
}

export function useChatThemeStyle(): React.CSSProperties {
  const [v, setV] = useState(0);
  useEffect(() => {
    const h = () => setV((x) => x + 1);
    window.addEventListener('saturn-theme', h);
    return () => window.removeEventListener('saturn-theme', h);
  }, []);
  void v;
  const id = ls.get(K_WALL) || 'space';
  if (id === 'photo') {
    const photo = ls.get(K_PHOTO);
    const dim = Number(ls.get(K_DIM) ?? '0.15');
    if (photo) {
      return {
        backgroundImage: `linear-gradient(rgba(0,0,0,${dim}),rgba(0,0,0,${dim})), url("${photo}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      };
    }
  }
  return (WALLPAPERS[id] ?? WALLPAPERS.space).style;
}

/* уменьшаем фото до ~1600px и сжимаем, чтобы поместилось в память браузера */
const compress = (f: File): Promise<string> =>
  new Promise((res, rej) => {
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k);
      cv.height = Math.round(img.height * k);
      cv.getContext('2d')?.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      res(cv.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = rej;
    img.src = url;
  });

export function AppearancePanel({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'wall' | 'color'>('wall');
  const [wall, setWall] = useState(ls.get(K_WALL) || 'space');
  const [accent, setAccent] = useState(ls.get(K_ACCENT) || ACCENTS.violet.hex);
  const [dim, setDim] = useState(Number(ls.get(K_DIM) ?? '0.15'));
  const fileRef = useRef<HTMLInputElement>(null);
  const photo = ls.get(K_PHOTO);

  const chooseWall = (id: string) => {
    ls.set(K_WALL, id);
    setWall(id);
    window.dispatchEvent(new Event('saturn-theme'));
  };
  const choosePhoto = async (f?: File) => {
    if (!f) return;
    try {
      const data = await compress(f);
      ls.set(K_PHOTO, data);
      chooseWall('photo');
    } catch {
      window.alert('Не удалось открыть фото.');
    }
  };
  const chooseAccent = (hex: string) => {
    ls.set(K_ACCENT, hex);
    setAccent(hex);
    applyAccent(hex);
  };

  const card = (selected: boolean): React.CSSProperties => ({
    height: 128,
    borderRadius: 14,
    border: `3px solid ${selected ? 'var(--saturn-accent,#7C4DFF)' : 'transparent'}`,
    boxShadow: '0 1px 4px rgba(0,0,0,.15)',
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'center',
    padding: 6,
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 13,
    overflow: 'hidden',
  });

  return (
    <div
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 3000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
    >
      <div style={{ background: '#fff', borderRadius: '20px 20px 0 0', padding: 18, width: 'min(560px,100%)', maxHeight: '88vh', overflowY: 'auto', color: '#1b1636' }}>
        <div style={{ fontSize: 19, fontWeight: 800, marginBottom: 12 }}>Оформление</div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          {(['wall', 'color'] as const).map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => setTab(t)}
              style={{
                flex: 1,
                padding: 10,
                borderRadius: 12,
                border: 'none',
                fontWeight: 700,
                cursor: 'pointer',
                background: tab === t ? 'var(--saturn-accent,#7C4DFF)' : '#f1ecfc',
                color: tab === t ? '#fff' : '#1b1636',
              }}
            >
              {t === 'wall' ? 'Обои чатов' : 'Цвет приложения'}
            </button>
          ))}
        </div>

        {tab === 'wall' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(96px,1fr))', gap: 10 }}>
              {Object.entries(WALLPAPERS).map(([id, w]) => (
                <button type="button" key={id} onClick={() => chooseWall(id)} style={{ ...card(wall === id), ...w.style, backgroundAttachment: 'scroll', backgroundColor: w.style.backgroundColor ?? '#fff', color: w.dark ? '#fff' : '#1b1636' }}>
                  {w.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                style={{
                  ...card(wall === 'photo'),
                  backgroundImage: photo ? `url("${photo}")` : undefined,
                  backgroundSize: 'cover',
                  backgroundColor: '#f1ecfc',
                  color: photo ? '#fff' : '#1b1636',
                  textShadow: photo ? '0 1px 3px rgba(0,0,0,.7)' : undefined,
                }}
              >
                {photo ? 'Своё фото' : '+ Своё фото'}
              </button>
            </div>
            <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => choosePhoto(e.target.files?.[0])} />
            {wall === 'photo' && photo && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, fontSize: 14 }}>
                Затемнение
                <input
                  type="range"
                  min={0}
                  max={0.6}
                  step={0.05}
                  value={dim}
                  onChange={(e) => {
                    setDim(Number(e.target.value));
                    ls.set(K_DIM, e.target.value);
                    window.dispatchEvent(new Event('saturn-theme'));
                  }}
                  style={{ flex: 1, accentColor: accent }}
                />
              </label>
            )}
            <div style={{ fontSize: 12, color: '#8a80b0', marginTop: 12 }}>
              Обои хранятся только на этом устройстве и никуда не отправляются.
            </div>
          </>
        )}

        {tab === 'color' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(110px,1fr))', gap: 10 }}>
              {Object.entries(ACCENTS).map(([id, a]) => (
                <button
                  type="button"
                  key={id}
                  onClick={() => chooseAccent(a.hex)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: 10,
                    borderRadius: 12,
                    cursor: 'pointer',
                    border: `2px solid ${accent.toLowerCase() === a.hex.toLowerCase() ? a.hex : '#eee'}`,
                    background: '#fff',
                    color: '#1b1636',
                    fontWeight: 600,
                  }}
                >
                  <span style={{ width: 22, height: 22, borderRadius: '50%', background: a.hex, flexShrink: 0 }} />
                  {a.name}
                </button>
              ))}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, fontWeight: 600 }}>
              Свой цвет
              <input type="color" value={accent} onChange={(e) => chooseAccent(e.target.value)} style={{ width: 52, height: 36, border: 'none', background: 'none' }} />
            </label>
            <div style={{ fontSize: 12, color: '#8a80b0', marginTop: 12 }}>
              Цвет меняет кнопки, выделения и акценты во всём «Сатурне». Светлая или тёмная тема — в Настройки → Общие.
            </div>
          </>
        )}

        <button
          type="button"
          onClick={onClose}
          style={{ marginTop: 16, width: '100%', padding: 12, borderRadius: 12, border: 'none', background: 'var(--saturn-accent,#7C4DFF)', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer' }}
        >
          Готово
        </button>
      </div>
    </div>
  );
}

export function ChatThemeMenuItem({ requestClose }: { requestClose: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <MenuItem size="300" radii="300" fill="None" after={<Icon size="100" src={Icons.Photo} />} onClick={() => setOpen(true)}>
        <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
          Обои и оформление
        </Text>
      </MenuItem>
      {open && (
        <AppearancePanel
          onClose={() => {
            setOpen(false);
            requestClose();
          }}
        />
      )}
    </>
  );
}

/* ================= экспорт чата ================= */
export function ExportChatMenuItem({ requestClose }: { requestClose: () => void }) {
  const ct = useClient();
  const roomId = useRoom();
  const [busy, setBusy] = useState<string>();
  const run = async () => {
    if (!window.confirm('Сохранить переписку этого чата в текстовый файл на устройство?\nФайл будет НЕ зашифрован — храните его аккуратно.')) return;
    const s = ct.session;
    const auth = { Authorization: `Bearer ${s.accessToken}` };
    const names = new Map<string, string>();
    const lines: string[] = [];
    let from: string | undefined;
    setBusy('Экспорт…');
    try {
      for (let page = 0; page < 50; page += 1) {
        const qs = new URLSearchParams({ dir: 'b', limit: '100' });
        if (from) qs.set('from', from);
        // eslint-disable-next-line no-await-in-loop
        const r = await fetch(`${s.baseUrl}/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/messages?${qs}`, { headers: auth });
        if (!r.ok) break;
        // eslint-disable-next-line no-await-in-loop
        const data = await r.json();
        for (const raw of data.chunk ?? []) {
          let ev = raw;
          if (ev.type === 'm.room.encrypted') {
            // eslint-disable-next-line no-await-in-loop
            ev = await ct.decryption.tryDecryptEvent(roomId, ev).catch(() => ev);
          }
          if (ev.type !== 'm.room.message' && ev.type !== 'm.sticker') continue;
          const c = ev.content ?? {};
          if (!c.body) continue;
          if (!names.has(ev.sender)) {
            try {
              // eslint-disable-next-line no-await-in-loop
              const p = await (await fetch(`${s.baseUrl}/_matrix/client/v3/profile/${encodeURIComponent(ev.sender)}`, { headers: auth })).json();
              names.set(ev.sender, p.displayname || ev.sender);
            } catch {
              names.set(ev.sender, ev.sender);
            }
          }
          const d = new Date(ev.origin_server_ts);
          const when = `${d.toLocaleDateString('ru-RU')} ${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
          const kind = ev.type === 'm.sticker' ? '[стикер] ' : c.msgtype && c.msgtype !== 'm.text' && c.msgtype !== 'm.notice' ? '[файл] ' : '';
          lines.push(`[${when}] ${names.get(ev.sender)}: ${kind}${c.body}`);
        }
        setBusy(`Экспорт… ${lines.length}`);
        if (!data.end || !(data.chunk ?? []).length) break;
        from = data.end;
      }
      lines.reverse();
      const blob = new Blob([`﻿${lines.join('\n')}\n`], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Чат-${new Date().toLocaleDateString('ru-RU')}.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch {
      window.alert('Не удалось выгрузить чат.');
    }
    setBusy(undefined);
    requestClose();
  };
  return (
    <MenuItem size="300" radii="300" fill="None" after={<Icon size="100" src={Icons.Download} />} onClick={run} disabled={!!busy}>
      <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
        {busy ?? 'Экспорт чата'}
      </Text>
    </MenuItem>
  );
}

/* ================= плашка о шифровании ================= */
export function EncryptionNotice() {
  const ct = useClient();
  const roomId = useRoom();
  const encrypted = ct.encryptedRooms?.read?.has?.(roomId);
  if (!encrypted) return null;
  return (
    <Box justifyContent="Center" style={{ padding: '8px 12px 4px' }}>
      <div style={{ maxWidth: 420, background: '#FFF4C2', color: '#5a4a10', borderRadius: 10, padding: '8px 12px', fontSize: 12.5, textAlign: 'center', lineHeight: 1.4 }}>
        🔒 Сообщения и файлы защищены сквозным шифрованием. Прочитать их могут только участники этого чата.
      </div>
    </Box>
  );
}
