/*
Сатурн: «ИИ-помощник» и «YouTube» отдельными окнами из бокового меню.
ИИ: запросы идут на свой сервер (/ai), он уже обращается к GigaChat — ключ в браузер не попадает.
YouTube: встроенный плеер youtube-nocookie по ссылке; скорость = как YouTube работает в вашей сети.
SPDX-License-Identifier: AGPL-3.0-only
*/
import React, { useEffect, useRef, useState } from 'react';
import { Avatar, Box, Icon, Icons, Text } from 'folds';
import { NavButton, NavItem, NavItemContent } from '../../../components/nav';
import { useClient } from '../../../hooks/useClient';

const PURPLE = '#7C4DFF';

function Shell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2500,
        background: '#f3f0fa',
        display: 'flex',
        flexDirection: 'column',
        color: '#1b1636',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '12px 16px',
          background: '#fff',
          borderBottom: '1px solid #e4ddf6',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Назад"
          style={{ border: 'none', background: 'none', fontSize: 26, cursor: 'pointer', color: '#1b1636' }}
        >
          ←
        </button>
        <div style={{ fontSize: 18, fontWeight: 700 }}>{title}</div>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>{children}</div>
    </div>
  );
}

type Msg = { role: 'user' | 'assistant'; content: string };
const AI_KEY = 'saturn-ai-history';

function AiWindow({ onClose }: { onClose: () => void }) {
  const ct = useClient();
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(AI_KEY) ?? '[]');
    } catch {
      return [];
    }
  });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(AI_KEY, JSON.stringify(msgs.slice(-40)));
    } catch {
      /* память браузера недоступна — живём без истории */
    }
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs]);

  const send = async () => {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...msgs, { role: 'user', content: q }];
    setMsgs(next);
    setText('');
    setBusy(true);
    try {
      const r = await fetch(`${window.location.origin}/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ct.session.accessToken}`,
        },
        body: JSON.stringify({ messages: next.slice(-12) }),
      });
      const data = await r.json().catch(() => ({}));
      const answer = r.ok ? data.answer : data.error || 'ИИ сейчас недоступен.';
      setMsgs((m) => [...m, { role: 'assistant', content: answer || '…' }]);
    } catch {
      setMsgs((m) => [...m, { role: 'assistant', content: 'Нет связи с сервером ИИ.' }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="ИИ-помощник" onClose={onClose}>
      <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {msgs.length === 0 && (
          <div style={{ textAlign: 'center', color: '#6b6f8a', marginTop: 40, lineHeight: 1.5 }}>
            <div style={{ fontSize: 40 }}>🪐</div>
            Спросите что угодно: составить письмо, посчитать, объяснить, придумать.
            <div style={{ fontSize: 12, marginTop: 8 }}>
              Вопросы из этого окна обрабатывает GigaChat (Сбер). Переписка в чатах туда не уходит.
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div
            // eslint-disable-next-line react/no-array-index-key
            key={i}
            style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '85%',
              background: m.role === 'user' ? PURPLE : '#fff',
              color: m.role === 'user' ? '#fff' : '#1b1636',
              padding: '10px 14px',
              borderRadius: 16,
              whiteSpace: 'pre-wrap',
              lineHeight: 1.45,
              boxShadow: '0 1px 2px rgba(0,0,0,.06)',
            }}
          >
            {m.content}
          </div>
        ))}
        {busy && <div style={{ color: '#6b6f8a' }}>Думаю…</div>}
        <div ref={endRef} />
      </div>
      <div style={{ display: 'flex', gap: 8, padding: 12, background: '#fff', borderTop: '1px solid #e4ddf6' }}>
        <button
          type="button"
          onClick={() => setMsgs([])}
          title="Новый разговор"
          style={{ border: '1px solid #d5cbf3', background: '#fff', borderRadius: 12, padding: '0 12px', cursor: 'pointer' }}
        >
          🗑
        </button>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder="Сообщение ИИ…"
          style={{ flex: 1, resize: 'none', borderRadius: 12, border: '1px solid #d5cbf3', padding: '10px 12px', fontSize: 15, fontFamily: 'inherit' }}
        />
        <button
          type="button"
          onClick={send}
          disabled={busy || !text.trim()}
          style={{ background: PURPLE, color: '#fff', border: 'none', borderRadius: 12, padding: '0 16px', fontSize: 18, cursor: 'pointer', opacity: busy || !text.trim() ? 0.6 : 1 }}
        >
          ➤
        </button>
      </div>
    </Shell>
  );
}

const ytId = (s: string): string | undefined => {
  const m =
    s.match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/) ?? s.trim().match(/^([\w-]{11})$/);
  return m?.[1];
};
const YT_KEY = 'saturn-yt-recent';

function YouTubeWindow({ onClose }: { onClose: () => void }) {
  const [link, setLink] = useState('');
  const [id, setId] = useState<string>();
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(YT_KEY) ?? '[]');
    } catch {
      return [];
    }
  });
  const play = (v?: string) => {
    if (!v) return;
    setId(v);
    const r = [v, ...recent.filter((x) => x !== v)].slice(0, 12);
    setRecent(r);
    try {
      localStorage.setItem(YT_KEY, JSON.stringify(r));
    } catch {
      /* без истории */
    }
  };
  return (
    <Shell title="YouTube" onClose={onClose}>
      <div style={{ padding: 12, display: 'flex', gap: 8, background: '#fff' }}>
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && play(ytId(link))}
          placeholder="Вставьте ссылку на видео YouTube"
          style={{ flex: 1, borderRadius: 12, border: '1px solid #d5cbf3', padding: '10px 12px', fontSize: 15 }}
        />
        <button
          type="button"
          onClick={() => play(ytId(link))}
          style={{ background: '#e53935', color: '#fff', border: 'none', borderRadius: 12, padding: '0 16px', fontWeight: 700, cursor: 'pointer' }}
        >
          ▶
        </button>
      </div>
      {link && !ytId(link) && (
        <div style={{ padding: '0 16px', color: '#e53935', fontSize: 14 }}>Это не похоже на ссылку YouTube</div>
      )}
      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {id ? (
          <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', background: '#000', borderRadius: 14, overflow: 'hidden' }}>
            <iframe
              title="YouTube"
              src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
            />
          </div>
        ) : (
          <div style={{ textAlign: 'center', color: '#6b6f8a', marginTop: 30, lineHeight: 1.5 }}>
            Скопируйте ссылку на видео (в YouTube: «Поделиться» → «Копировать») и вставьте сюда.
            <div style={{ fontSize: 12, marginTop: 8 }}>
              Видео загружается напрямую с YouTube — скорость такая же, как у YouTube в вашей сети.
            </div>
          </div>
        )}
        {recent.length > 0 && (
          <>
            <div style={{ fontWeight: 700 }}>Недавние</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
              {recent.map((v) => (
                <button
                  type="button"
                  key={v}
                  onClick={() => play(v)}
                  style={{ border: 'none', padding: 0, background: 'none', cursor: 'pointer' }}
                >
                  <img
                    alt="Видео"
                    src={`https://i.ytimg.com/vi/${v}/mqdefault.jpg`}
                    style={{ width: '100%', borderRadius: 10, aspectRatio: '16 / 9', objectFit: 'cover', background: '#ddd' }}
                  />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}

function AppNavItem({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <NavItem variant="Background" radii="400">
      <NavButton onClick={onClick}>
        <NavItemContent>
          <Box as="span" grow="Yes" alignItems="Center" gap="200">
            <Avatar size="200" radii="400">
              <Icon src={icon as never} size="100" />
            </Avatar>
            <Box as="span" grow="Yes">
              <Text as="span" size="Inherit" truncate>
                {label}
              </Text>
            </Box>
          </Box>
        </NavItemContent>
      </NavButton>
    </NavItem>
  );
}

export function SaturnAppsNav() {
  const [open, setOpen] = useState<'ai' | 'yt'>();
  return (
    <>
      <AppNavItem icon={Icons.Bulb as unknown as string} label="ИИ-помощник" onClick={() => setOpen('ai')} />
      <AppNavItem icon={Icons.Play as unknown as string} label="YouTube" onClick={() => setOpen('yt')} />
      {open === 'ai' && <AiWindow onClose={() => setOpen(undefined)} />}
      {open === 'yt' && <YouTubeWindow onClose={() => setOpen(undefined)} />}
    </>
  );
}
