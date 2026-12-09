/*
Сатурн: кто сейчас в сети — зелёная точка на аватаре и «в сети» в шапке личного чата.
SPDX-License-Identifier: AGPL-3.0-only
*/
import React from 'react';
import { useClient } from '../hooks/useClient';
import { useUserPresence } from '../hooks/useUserPresence';

type Ct = ReturnType<typeof useClient>;

/** собеседник в личном чате (или undefined для групп) */
export const directPeer = (ct: Ct, roomId: string): string | undefined => {
  if (!ct.directRooms.read.has(roomId)) return undefined;
  const u = ct.directRoomToUser.read.get(roomId);
  if (u) return u;
  const heroes = (ct.roomToSummary.read.get(roomId) as any)?.['m.heroes'];
  return Array.isArray(heroes) && heroes.length === 1 ? heroes[0] : undefined;
};

/** все личные чаты с этим человеком */
export const roomsWithPeer = (ct: Ct, userId: string): string[] =>
  Array.from(ct.directRooms.read).filter((r: any) => directPeer(ct, r) === userId) as string[];

function Dot({ userId }: { userId: string }) {
  const p = useUserPresence(userId);
  if (!p || (p.presence !== 'online' && !p.active)) return null;
  return (
    <span
      title="В сети"
      style={{
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: 13,
        height: 13,
        borderRadius: '50%',
        background: '#22c55e',
        border: '2px solid #fff',
        pointerEvents: 'none',
      }}
    />
  );
}

export function OnlineDot({ roomId, userId }: { roomId?: string; userId?: string }) {
  const ct = useClient();
  const uid = userId ?? (roomId ? directPeer(ct, roomId) : undefined);
  return uid ? <Dot userId={uid} /> : null;
}

function Line({ userId }: { userId: string }) {
  const p = useUserPresence(userId);
  const online = p && (p.presence === 'online' || p.active);
  const away = p?.presence === 'unavailable';
  return (
    <span style={{ fontSize: 13, color: online ? '#16a34a' : '#6b6f8a', fontWeight: online ? 600 : 400 }}>
      {online ? 'в сети' : away ? 'отошёл(ла)' : 'не в сети'}
    </span>
  );
}

export function PresenceLine({ roomId }: { roomId: string }) {
  const ct = useClient();
  const uid = directPeer(ct, roomId);
  return uid ? <Line userId={uid} /> : null;
}
