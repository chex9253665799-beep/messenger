/*
Сатурн: «Удалить у себя» — сообщение скрывается только у вас (на всех ваших устройствах),
у собеседников остаётся. Список скрытых хранится в данных вашего аккаунта на своём сервере.
SPDX-License-Identifier: AGPL-3.0-only
*/
import React, { useEffect, useState } from 'react';
import { Icon, Icons, MenuItem, Text } from 'folds';
import { useClient } from '../../hooks/useClient';

const TYPE = 'ru.saturn.hidden_events';
const LIMIT = 5000;
let hidden = new Set<string>();
let loadedFor: string | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

type Session = { baseUrl: string; accessToken: string; userId: string };
const url = (s: Session) =>
  `${s.baseUrl}/_matrix/client/v3/user/${encodeURIComponent(s.userId)}/account_data/${TYPE}`;

async function load(s: Session) {
  if (loadedFor === s.userId) return;
  loadedFor = s.userId;
  try {
    const r = await fetch(url(s), { headers: { Authorization: `Bearer ${s.accessToken}` } });
    if (r.ok) {
      const data = await r.json();
      hidden = new Set<string>(Array.isArray(data.ids) ? data.ids : []);
      notify();
    }
  } catch {
    loadedFor = undefined;
  }
}

async function hide(s: Session, eventId: string) {
  hidden.add(eventId);
  notify();
  const ids = Array.from(hidden).slice(-LIMIT);
  await fetch(url(s), {
    method: 'PUT',
    headers: { Authorization: `Bearer ${s.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  }).catch(() => undefined);
}

export const isHiddenEvent = (id?: string) => !!id && hidden.has(id);

/** Подписка ленты на изменения списка скрытых; заодно загружает его один раз. */
export function useHiddenEvents(): number {
  const ct = useClient();
  const [v, setV] = useState(0);
  useEffect(() => {
    const l = () => setV((x) => x + 1);
    listeners.add(l);
    load(ct.session as Session);
    return () => {
      listeners.delete(l);
    };
  }, [ct]);
  return v;
}

export function MessageHideItem({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const ct = useClient();
  return (
    <MenuItem
      size="300"
      radii="300"
      fill="None"
      variant="Critical"
      after={<Icon size="100" src={Icons.EyeBlind ?? Icons.Cross} />}
      onClick={() => {
        hide(ct.session as Session, eventId);
        onClose();
      }}
    >
      <Text as="span" size="T300" truncate style={{ flexGrow: 1 }}>
        Удалить у себя
      </Text>
    </MenuItem>
  );
}
