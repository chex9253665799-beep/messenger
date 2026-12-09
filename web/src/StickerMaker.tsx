/*
Сатурн: мастерская стикеров. Фото → обрезка → подпись → стикер в личном наборе.
Картинка обрабатывается в браузере и загружается только на свой сервер.
SPDX-License-Identifier: AGPL-3.0-only
*/
import React, { useCallback, useEffect, useRef, useState } from 'react';

type Props = {
  baseUrl: string;
  accessToken: string;
  userId: string;
  onClose: () => void;
  onSend: (mxc: string, shortcode: string, label: string) => void;
};

const SIZE = 384;

type Fx = 'normal' | 'cartoon' | 'comic' | 'pop' | 'bw';
const FX: { id: Fx; name: string }[] = [
  { id: 'normal', name: 'Как есть' },
  { id: 'cartoon', name: 'Мультик' },
  { id: 'comic', name: 'Комикс' },
  { id: 'pop', name: 'Поп-арт' },
  { id: 'bw', name: 'Ч/Б' },
];

/* мультяшная обработка прямо на устройстве: упрощение цветов + контуры */
function applyFx(g: CanvasRenderingContext2D, fx: Fx) {
  if (fx === 'normal') return;
  const img = g.getImageData(0, 0, SIZE, SIZE);
  const d = img.data;
  const n = SIZE * SIZE;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i += 1) lum[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  // размытие яркости 3×3, чтобы контуры были чище
  const bl = new Float32Array(n);
  for (let y = 1; y < SIZE - 1; y += 1)
    for (let x = 1; x < SIZE - 1; x += 1) {
      let s = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) s += lum[(y + dy) * SIZE + x + dx];
      bl[y * SIZE + x] = s / 9;
    }
  const levels = fx === 'comic' ? 4 : fx === 'pop' ? 3 : 6;
  const step = 255 / (levels - 1);
  const sat = fx === 'pop' ? 1.8 : fx === 'cartoon' ? 1.35 : 1.15;
  const thr = fx === 'comic' ? 38 : fx === 'cartoon' ? 52 : 60;
  for (let y = 1; y < SIZE - 1; y += 1)
    for (let x = 1; x < SIZE - 1; x += 1) {
      const i = y * SIZE + x;
      const o = i * 4;
      if (d[o + 3] < 10) continue;
      let r = d[o];
      let gg = d[o + 1];
      let b = d[o + 2];
      if (fx === 'bw') {
        const v = Math.min(255, Math.max(0, (lum[i] - 128) * 1.35 + 128));
        r = v;
        gg = v;
        b = v;
      } else {
        const m = (r + gg + b) / 3;
        r = m + (r - m) * sat;
        gg = m + (gg - m) * sat;
        b = m + (b - m) * sat;
      }
      r = Math.round(Math.min(255, Math.max(0, r)) / step) * step;
      gg = Math.round(Math.min(255, Math.max(0, gg)) / step) * step;
      b = Math.round(Math.min(255, Math.max(0, b)) / step) * step;
      const gx = -bl[i - SIZE - 1] - 2 * bl[i - 1] - bl[i + SIZE - 1] + bl[i - SIZE + 1] + 2 * bl[i + 1] + bl[i + SIZE + 1];
      const gy = -bl[i - SIZE - 1] - 2 * bl[i - SIZE] - bl[i - SIZE + 1] + bl[i + SIZE - 1] + 2 * bl[i + SIZE] + bl[i + SIZE + 1];
      if (Math.sqrt(gx * gx + gy * gy) > thr) {
        r = 27;
        gg = 22;
        b = 54;
      }
      d[o] = r;
      d[o + 1] = gg;
      d[o + 2] = b;
    }
  if (fx === 'pop') {
    // точки как в комиксах
    for (let y = 0; y < SIZE; y += 6)
      for (let x = (y / 6) % 2 ? 3 : 0; x < SIZE; x += 6) {
        const o = (y * SIZE + x) * 4;
        if (d[o + 3] > 10 && lum[y * SIZE + x] < 140) {
          d[o] *= 0.6;
          d[o + 1] *= 0.6;
          d[o + 2] *= 0.6;
        }
      }
  }
  g.putImageData(img, 0, 0);
}
const PURPLE = 'var(--saturn-accent, #7C4DFF)';

const btn = (primary?: boolean): React.CSSProperties => ({
  padding: '10px 16px',
  borderRadius: 12,
  border: primary ? 'none' : '1px solid #d5cbf3',
  background: primary ? PURPLE : '#fff',
  color: primary ? '#fff' : '#1b1636',
  fontSize: 15,
  fontWeight: 600,
  cursor: 'pointer',
});

const chip = (on: boolean): React.CSSProperties => ({
  padding: '6px 12px',
  borderRadius: 20,
  border: `2px solid ${on ? PURPLE : '#e4ddf6'}`,
  background: on ? '#e9e0ff' : '#fff',
  color: '#1b1636',
  fontSize: 14,
  cursor: 'pointer',
});

const translit = (s: string) => {
  const m: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
    к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
    х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  };
  return s
    .toLowerCase()
    .split('')
    .map((c) => m[c] ?? c)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
};

function Thumb({ mxc, baseUrl, accessToken }: { mxc: string; baseUrl: string; accessToken: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let u: string | undefined;
    const m = mxc.match(/^mxc:\/\/([^/]+)\/(.+)$/);
    if (!m) return undefined;
    fetch(`${baseUrl}/_matrix/client/v1/media/download/${m[1]}/${m[2]}`, { headers: { Authorization: `Bearer ${accessToken}` } })
      .then((r) => r.blob())
      .then((b) => {
        u = URL.createObjectURL(b);
        setSrc(u);
      })
      .catch(() => undefined);
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [mxc, baseUrl, accessToken]);
  return src ? <img alt="" src={src} style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'contain' }} /> : <div style={{ aspectRatio: '1 / 1', background: '#f1ecfc', borderRadius: 10 }} />;
}

function MyStickers({ baseUrl, accessToken, userId }: { baseUrl: string; accessToken: string; userId: string }) {
  const path = `${baseUrl}/_matrix/client/v3/user/${encodeURIComponent(userId)}/account_data/im.ponies.user_emotes`;
  const auth = { Authorization: `Bearer ${accessToken}` };
  const [pack, setPack] = useState<any>();
  const [err, setErr] = useState<string>();
  useEffect(() => {
    fetch(path, { headers: auth })
      .then((r) => (r.ok ? r.json() : {}))
      .then(setPack)
      .catch(() => setErr('Не удалось загрузить'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const remove = async (code: string) => {
    if (!window.confirm('Удалить этот стикер из «Мои стикеры»?')) return;
    const next = { ...pack, images: { ...(pack?.images ?? {}) } };
    delete next.images[code];
    const r = await fetch(path, { method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
    if (r.ok) setPack(next);
    else setErr('Не удалось удалить');
  };
  const items = Object.entries((pack?.images ?? {}) as Record<string, any>);
  return (
    <div>
      {err && <div style={{ color: '#e53935' }}>{err}</div>}
      {pack && items.length === 0 && <div style={{ color: '#6b6f8a' }}>Своих стикеров пока нет</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(90px,1fr))', gap: 10 }}>
        {items.map(([code, img]) => (
          <div key={code} style={{ position: 'relative', border: '1px solid #eee', borderRadius: 12, padding: 4 }}>
            <Thumb mxc={img.url} baseUrl={baseUrl} accessToken={accessToken} />
            <div style={{ fontSize: 11, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{img.body}</div>
            <button
              type="button"
              onClick={() => remove(code)}
              aria-label="Удалить стикер"
              style={{ position: 'absolute', top: -8, right: -8, width: 28, height: 28, borderRadius: '50%', border: 'none', background: '#e53935', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StickerMaker({ baseUrl, accessToken, userId, onClose, onSend }: Props) {
  const [view, setView] = useState<'make' | 'mine'>('make');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<HTMLImageElement>();
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [shape, setShape] = useState<'circle' | 'rounded' | 'square'>('circle');
  const [outline, setOutline] = useState(true);
  const [caption, setCaption] = useState('');
  const [fx, setFx] = useState<Fx>('normal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const drag = useRef<{ x: number; y: number; px: number; py: number }>();

  const draw = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, SIZE, SIZE);
    if (!img) {
      g.fillStyle = '#f3f0fa';
      g.fillRect(0, 0, SIZE, SIZE);
      g.fillStyle = '#8a80b0';
      g.font = '600 20px sans-serif';
      g.textAlign = 'center';
      g.fillText('Выберите фото', SIZE / 2, SIZE / 2);
      return;
    }
    const pad = outline ? 14 : 4;
    const inner = SIZE - pad * 2;
    const clip = () => {
      g.beginPath();
      if (shape === 'circle') g.arc(SIZE / 2, SIZE / 2, inner / 2, 0, Math.PI * 2);
      else if (shape === 'rounded') g.roundRect(pad, pad, inner, inner, 56);
      else g.rect(pad, pad, inner, inner);
    };
    // белая обводка как у настоящего стикера
    if (outline) {
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.25)';
      g.shadowBlur = 10;
      g.shadowOffsetY = 3;
      g.fillStyle = '#fff';
      g.beginPath();
      if (shape === 'circle') g.arc(SIZE / 2, SIZE / 2, inner / 2 + 10, 0, Math.PI * 2);
      else if (shape === 'rounded') g.roundRect(pad - 10, pad - 10, inner + 20, inner + 20, 64);
      else g.rect(pad - 10, pad - 10, inner + 20, inner + 20);
      g.fill();
      g.restore();
    }
    g.save();
    clip();
    g.clip();
    const scale = (Math.max(inner / img.width, inner / img.height)) * zoom;
    const w = img.width * scale;
    const h = img.height * scale;
    g.drawImage(img, SIZE / 2 - w / 2 + pos.x, SIZE / 2 - h / 2 + pos.y, w, h);
    g.restore();
    applyFx(g, fx);
    if (caption.trim()) {
      const text = caption.trim();
      let fs = 56;
      g.font = `800 ${fs}px sans-serif`;
      while (g.measureText(text).width > SIZE - 30 && fs > 22) {
        fs -= 2;
        g.font = `800 ${fs}px sans-serif`;
      }
      g.textAlign = 'center';
      g.lineJoin = 'round';
      g.lineWidth = fs / 4;
      g.strokeStyle = '#fff';
      g.strokeText(text, SIZE / 2, SIZE - 22);
      g.fillStyle = '#5a2edc';
      g.fillText(text, SIZE / 2, SIZE - 22);
    }
  }, [img, zoom, pos, shape, outline, caption, fx]);

  useEffect(draw, [draw]);

  const pick = (f?: File) => {
    if (!f) return;
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => {
      setImg(im);
      setZoom(1);
      setPos({ x: 0, y: 0 });
      URL.revokeObjectURL(url);
    };
    im.onerror = () => setError('Не удалось открыть изображение');
    im.src = url;
  };

  const pointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
  };
  const pointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const k = SIZE / (canvasRef.current?.clientWidth || SIZE);
    setPos({
      x: drag.current.px + (e.clientX - drag.current.x) * k,
      y: drag.current.py + (e.clientY - drag.current.y) * k,
    });
  };

  const save = async () => {
    const cv = canvasRef.current;
    if (!cv || !img) return;
    setBusy(true);
    setError(undefined);
    try {
      const blob: Blob = await new Promise((res, rej) =>
        cv.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png')
      );
      const auth = { Authorization: `Bearer ${accessToken}` };
      const label = caption.trim() || 'Мой стикер';
      const code = `${translit(label) || 'sticker'}-${Date.now().toString(36)}`;
      const up = await fetch(
        `${baseUrl}/_matrix/media/v3/upload?filename=${encodeURIComponent(`${code}.png`)}`,
        { method: 'POST', headers: { ...auth, 'Content-Type': 'image/png' }, body: blob }
      );
      if (!up.ok) throw new Error('upload');
      const mxc: string = (await up.json()).content_uri;

      const path = `${baseUrl}/_matrix/client/v3/user/${encodeURIComponent(userId)}/account_data/im.ponies.user_emotes`;
      const cur = await fetch(path, { headers: auth });
      const pack = cur.ok ? await cur.json() : {};
      pack.pack = { display_name: 'Мои стикеры', ...(pack.pack ?? {}) };
      pack.images = pack.images ?? {};
      pack.images[code] = {
        url: mxc,
        body: label,
        usage: ['sticker'],
        info: { w: SIZE, h: SIZE, mimetype: 'image/png', size: blob.size },
      };
      const put = await fetch(path, {
        method: 'PUT',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify(pack),
      });
      if (!put.ok) throw new Error('save');
      onSend(mxc, code, label);
      onClose();
    } catch {
      setError('Не получилось сохранить стикер. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Мастерская стикеров"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(20,14,40,0.55)',
        zIndex: 2000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 20,
          padding: 18,
          width: 'min(420px, 100%)',
          maxHeight: '100%',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          color: '#1b1636',
          fontFamily: 'inherit',
        }}
      >
        <div style={{ display: 'flex', gap: 8 }}>
          {(['make', 'mine'] as const).map((v) => (
            <button
              type="button"
              key={v}
              onClick={() => setView(v)}
              style={{ ...chip(view === v), flex: 1, fontWeight: 700, padding: '8px 12px' }}
            >
              {v === 'make' ? 'Сделать стикер' : 'Мои стикеры'}
            </button>
          ))}
        </div>
        {view === 'mine' && <MyStickers baseUrl={baseUrl} accessToken={accessToken} userId={userId} />}
        {view === 'mine' && (
          <button type="button" style={btn()} onClick={onClose}>
            Закрыть
          </button>
        )}
        <div style={{ display: view === 'make' ? 'contents' : 'none' }}>
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={() => (drag.current = undefined)}
          onClick={() => !img && fileRef.current?.click()}
          style={{
            width: '100%',
            aspectRatio: '1 / 1',
            borderRadius: 14,
            background:
              'repeating-conic-gradient(#f1ecfc 0% 25%, #fff 0% 50%) 50% / 24px 24px',
            touchAction: 'none',
            cursor: img ? 'grab' : 'pointer',
          }}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => pick(e.target.files?.[0])}
        />
        {img && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
            Масштаб
            <input
              type="range"
              min={1}
              max={4}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              style={{ flex: 1, accentColor: PURPLE }}
            />
          </label>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" style={chip(shape === 'circle')} onClick={() => setShape('circle')}>
            Круг
          </button>
          <button type="button" style={chip(shape === 'rounded')} onClick={() => setShape('rounded')}>
            Скруглённый
          </button>
          <button type="button" style={chip(shape === 'square')} onClick={() => setShape('square')}>
            Квадрат
          </button>
          <button type="button" style={chip(outline)} onClick={() => setOutline(!outline)}>
            Белая обводка
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {FX.map((f) => (
            <button type="button" key={f.id} style={chip(fx === f.id)} onClick={() => setFx(f.id)}>
              {f.name}
            </button>
          ))}
        </div>
        <input
          value={caption}
          maxLength={30}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Подпись (необязательно)"
          style={{
            padding: '10px 12px',
            borderRadius: 12,
            border: '1px solid #d5cbf3',
            fontSize: 15,
            outline: 'none',
          }}
        />
        {error && <div style={{ color: '#e53935', fontSize: 14 }}>{error}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
          <button type="button" style={btn()} onClick={() => fileRef.current?.click()} disabled={busy}>
            {img ? 'Другое фото' : 'Выбрать фото'}
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={btn()} onClick={onClose} disabled={busy}>
              Отмена
            </button>
            <button
              type="button"
              style={{ ...btn(true), opacity: !img || busy ? 0.6 : 1 }}
              onClick={save}
              disabled={!img || busy}
            >
              {busy ? 'Сохраняю…' : 'Готово'}
            </button>
          </div>
        </div>
        <div style={{ fontSize: 12, color: '#8a80b0' }}>
          Двигайте фото пальцем или мышкой. Стикер сохранится в «Мои стикеры» и отправится в чат.
        </div>
        </div>
      </div>
    </div>
  );
}
