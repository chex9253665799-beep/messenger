/*
Сатурн: вторая строка в списке чатов — последнее сообщение и время (как в привычных мессенджерах).
Зашифрованные сообщения расшифровываются прямо на устройстве.
SPDX-License-Identifier: AGPL-3.0-only
*/
import React, { useEffect, useState } from 'react';
import { Box, Text } from 'folds';
import { useClient } from '../../hooks/useClient';
import { SaturnTicks } from '../room/message/SaturnTicks';

type Ev = {
  type: string;
  sender: string;
  origin_server_ts: number;
  event_id: string;
  content?: Record<string, any>;
};

const pad = (n: number) => String(n).padStart(2, '0');

export const chatTime = (ts?: number): string => {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (diff === 1) return 'Вчера';
  if (diff < 7) return ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][d.getDay()];
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`;
};

const describe = (ev: Ev): string => {
  const c = ev.content ?? {};
  if (!ev.content || Object.keys(c).length === 0) return 'Сообщение удалено';
  if (ev.type === 'm.sticker') return '🖼 Стикер';
  if (ev.type === 'm.room.encrypted') return '🔒 Сообщение';
  const body = typeof c.body === 'string' ? c.body : '';
  switch (c.msgtype) {
    case 'm.image':
      return '📷 Фото';
    case 'm.video':
      return body.startsWith('Кружок') ? '⭕ Видеосообщение' : '🎬 Видео';
    case 'm.audio':
      return body.startsWith('Голосовое') ? '🎤 Голосовое сообщение' : '🎵 Аудио';
    case 'm.file':
      return `📎 ${body}`;
    case 'm.location':
      return '📍 Место';
    default:
      return body
        .split('\n')
        .filter((l) => !l.startsWith('> '))
        .join(' ')
        .trim();
  }
};

export function ChatPreviewRows({
  roomId,
  roomName,
  event,
  strong,
}: {
  roomId: string;
  roomName: string;
  event?: Ev;
  strong?: boolean;
}) {
  const ct = useClient();
  const [text, setText] = useState<string>(() => (event ? describe(event) : ''));

  useEffect(() => {
    let alive = true;
    if (!event) {
      setText('');
      return undefined;
    }
    setText(describe(event));
    if (event.type === 'm.room.encrypted') {
      ct.decryption
        .tryDecryptEvent(roomId, event as never)
        .then((dec: Ev) => alive && setText(describe(dec)))
        .catch(() => undefined);
    }
    return () => {
      alive = false;
    };
  }, [ct, roomId, event]);

  const mine = event?.sender === ct.session.userId;
  return (
    <Box as="span" grow="Yes" direction="Column" style={{ minWidth: 0 }}>
      <Box as="span" alignItems="Center" gap="200">
        <Text as="span" size="T400" priority={strong ? '500' : '400'} truncate style={{ flexGrow: 1, fontWeight: 600 }}>
          {roomName}
        </Text>
        {event && (
          <Text as="span" size="T200" priority="300" style={{ flexShrink: 0, color: strong ? 'var(--saturn-accent, #7C4DFF)' : undefined }}>
            {chatTime(event.origin_server_ts)}
          </Text>
        )}
      </Box>
      {event && (
        <Text as="span" size="T300" priority="300" truncate>
          {mine && <><SaturnTicks roomId={roomId} ts={event.origin_server_ts} />{' '}</>}
          {text}
        </Text>
      )}
    </Box>
  );
}
