/*
Сатурн: «Очистить историю» в меню чата.
Удаляет сообщения с сервера (Matrix redaction): свои — всегда, чужие — если вы админ чата.
SPDX-License-Identifier: AGPL-3.0-only
*/
import React, { useState } from 'react';
import { Icon, Icons, MenuItem, Text } from 'folds';
import { useClient } from '../../hooks/useClient';
import { useRoom } from '../../hooks/useRoom';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ClearHistoryMenuItem({ requestClose }: { requestClose: () => void }) {
  const ct = useClient();
  const roomId = useRoom();
  const [progress, setProgress] = useState<string>();

  const run = async () => {
    const ok = window.confirm(
      'Очистить историю этого чата?\n\n' +
        'Сообщения удалятся с сервера у всех участников. Ваши сообщения удаляются всегда, ' +
        'чужие — только если вы администратор чата. Отменить это нельзя.'
    );
    if (!ok) return;
    const base = ct.session.baseUrl;
    const auth = { Authorization: `Bearer ${ct.session.accessToken}` };
    const me = ct.session.userId;
    const rid = encodeURIComponent(roomId);
    let from: string | undefined;
    let done = 0;
    let skipped = 0;
    setProgress('Подготовка…');
    try {
      for (let page = 0; page < 200; page += 1) {
        const qs = new URLSearchParams({ dir: 'b', limit: '100' });
        if (from) qs.set('from', from);
        // eslint-disable-next-line no-await-in-loop
        const resp = await fetch(`${base}/_matrix/client/v3/rooms/${rid}/messages?${qs}`, {
          headers: auth,
        });
        if (!resp.ok) break;
        // eslint-disable-next-line no-await-in-loop
        const data = await resp.json();
        const events: Array<Record<string, any>> = data.chunk ?? [];
        for (const ev of events) {
          const isState = typeof ev.state_key === 'string';
          const already =
            ev.unsigned?.redacted_because || !ev.content || Object.keys(ev.content).length === 0;
          if (isState || already || ev.type === 'm.room.redaction') continue;
          const txn = `clr${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
          // eslint-disable-next-line no-await-in-loop
          const r = await fetch(
            `${base}/_matrix/client/v3/rooms/${rid}/redact/${encodeURIComponent(ev.event_id)}/${txn}`,
            {
              method: 'PUT',
              headers: { ...auth, 'Content-Type': 'application/json' },
              body: JSON.stringify({ reason: 'Очистка истории' }),
            }
          );
          if (r.status === 429) {
            // eslint-disable-next-line no-await-in-loop
            await sleep(2000);
          }
          if (r.ok) done += 1;
          else if (ev.sender !== me) skipped += 1;
          setProgress(`Удалено: ${done}`);
          // eslint-disable-next-line no-await-in-loop
          await sleep(120);
        }
        if (!data.end || events.length === 0) break;
        from = data.end;
      }
      setProgress(undefined);
      window.alert(
        skipped > 0
          ? `Готово. Удалено сообщений: ${done}. Чужих без прав администратора: ${skipped}.`
          : `Готово. Удалено сообщений: ${done}.`
      );
    } catch {
      setProgress(undefined);
      window.alert('Не удалось очистить историю. Проверьте связь и попробуйте ещё раз.');
    }
    requestClose();
  };

  return (
    <>
      <MenuItem
        onClick={run}
        variant="Critical"
        fill="None"
        size="300"
        after={<Icon size="100" src={Icons.Delete} />}
        radii="300"
        disabled={!!progress}
      >
        <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
          {progress ?? 'Очистить историю'}
        </Text>
      </MenuItem>
      {progress && (
        <div
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 90,
            transform: 'translateX(-50%)',
            background: '#1b1636',
            color: '#fff',
            padding: '10px 16px',
            borderRadius: 12,
            zIndex: 3000,
            fontSize: 14,
          }}
        >
          Очистка истории… {progress}
        </div>
      )}
    </>
  );
}
