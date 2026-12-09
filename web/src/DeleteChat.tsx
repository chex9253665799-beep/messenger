/*
Сатурн: «Удалить чат» в меню чата в списке.
Админ может удалить чат у всех: все участники исключаются, вход закрывается, чат пропадает из списков.
Любой может удалить чат у себя: выйти и забыть его.
SPDX-License-Identifier: AGPL-3.0-only
*/
import React, { useState } from 'react';
import { Icon, Icons, MenuItem, Text } from 'folds';
import { useClient } from '../../hooks/useClient';
import { deleteJoinRooms } from '../../../client/syncWriter/utils';

export function DeleteChatMenuItem({ roomId, requestClose }: { roomId: string; requestClose: () => void }) {
  const ct = useClient();
  const [busy, setBusy] = useState<string>();

  const run = async () => {
    const base = ct.session.baseUrl;
    const me = ct.session.userId;
    const auth = { Authorization: `Bearer ${ct.session.accessToken}` };
    const rid = encodeURIComponent(roomId);
    const api = (path: string, method = 'GET', body?: unknown) =>
      fetch(`${base}/_matrix/client/v3/rooms/${rid}${path}`, {
        method,
        headers: body !== undefined ? { ...auth, 'Content-Type': 'application/json' } : auth,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

    // может ли пользователь исключать участников
    let canKick = false;
    try {
      const create = await (await api('/state/m.room.create/')).json();
      const pl = await (await api('/state/m.room.power_levels/')).json();
      const creators: string[] = [create?.sender, ...(create?.additional_creators ?? [])];
      const myLevel = pl?.users?.[me] ?? pl?.users_default ?? 0;
      canKick = creators.includes(me) || myLevel >= (pl?.kick ?? 50);
    } catch {
      canKick = false;
    }

    let forAll = false;
    if (canKick) {
      forAll = window.confirm(
        'Удалить чат у ВСЕХ участников?\n\nВсе будут исключены из чата, и он пропадёт у всех. Отменить нельзя.\n\n' +
          '«Отмена» — выбрать удаление только у себя.'
      );
    }
    if (!forAll && !window.confirm('Удалить чат у себя?\n\nВы выйдете из чата, и он пропадёт из вашего списка.')) return;

    try {
      if (forAll) {
        setBusy('Удаляем участников…');
        await api('/state/m.room.join_rules/', 'PUT', { join_rule: 'invite' });
        const members = await (await api('/members')).json();
        for (const ev of members?.chunk ?? []) {
          const uid = ev.state_key;
          const m = ev.content?.membership;
          if (uid && uid !== me && (m === 'join' || m === 'invite' || m === 'knock')) {
            // eslint-disable-next-line no-await-in-loop
            await api('/kick', 'POST', { user_id: uid, reason: 'Чат удалён' });
          }
        }
      }
      setBusy('Удаляем чат…');
      await api('/leave', 'POST', {});
      await api('/forget', 'POST', {});
      deleteJoinRooms(ct, [roomId]);
      if (decodeURIComponent(window.location.hash).includes(roomId)) window.location.hash = '#/home/';
      requestClose();
    } catch (e) {
      setBusy(undefined);
      window.alert(`Не удалось удалить чат: ${e instanceof Error ? e.message : e}`);
    }
  };

  return (
    <MenuItem
      onClick={busy ? undefined : run}
      variant="Critical"
      fill="None"
      size="300"
      after={<Icon size="100" src={Icons.Delete} />}
      radii="300"
    >
      <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
        {busy ?? 'Удалить чат'}
      </Text>
    </MenuItem>
  );
}
