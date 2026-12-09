/*
Сатурн: галочки у своих сообщений, как в WhatsApp.
✓ — отправлено, ✓✓ цветом приложения — прочитано собеседником.
SPDX-License-Identifier: AGPL-3.0-only
*/
import React from 'react';
import { useClient } from '../../../hooks/useClient';
import { useEventReceiptsAfterTs } from '../../../hooks/useEventReceipts';

export function SaturnTicks({ roomId, ts, threadId }: { roomId: string; ts: number; threadId?: string }) {
  const ct = useClient();
  const receipts = useEventReceiptsAfterTs(roomId, ts, threadId);
  const read = receipts.some((r) => r.userId !== ct.session.userId);
  return (
    <span
      title={read ? 'Прочитано' : 'Отправлено'}
      style={{
        marginLeft: 4,
        fontWeight: 700,
        letterSpacing: read ? -3 : 0,
        color: read ? 'var(--saturn-accent, #7C4DFF)' : 'inherit',
        opacity: read ? 1 : 0.6,
      }}
    >
      {read ? '✓✓' : '✓'}
    </span>
  );
}
