/*
Сатурн: голосовые сообщения (волна + кнопка) и видеокружки (честный круг, без рамки),
как в привычных мессенджерах. Файлы скачиваются со своего сервера и расшифровываются на устройстве.
SPDX-License-Identifier: AGPL-3.0-only
*/
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useClient } from '../../hooks/useClient';
import { decryptFile } from '../../utils/matrix';

const ACCENT = 'var(--saturn-accent, #7C4DFF)';
type Content = Record<string, any>;

export const isVoiceContent = (c: Content) =>
  !!c && (c['org.matrix.msc3245.voice'] !== undefined || String(c.body ?? '').startsWith('Голосовое'));
export const isCircleContent = (c: Content) =>
  !!c && (c['ru.saturn.circle'] === true || String(c.body ?? '').startsWith('Кружок'));

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function useMediaBlob(content: Content) {
  const ct = useClient();
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    let obj: string | undefined;
    const enc = content.file;
    const mxc: string | undefined = enc?.url ?? content.url;
    const m = mxc?.match(/^mxc:\/\/([^/]+)\/(.+)$/);
    if (!m) {
      setError(true);
      return undefined;
    }
    const mime = content.info?.mimetype ?? 'application/octet-stream';
    fetch(`${ct.session.baseUrl}/_matrix/client/v1/media/download/${m[1]}/${m[2]}`, {
      headers: { Authorization: `Bearer ${ct.session.accessToken}` },
    })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      })
      .then(async (buf) => (enc ? decryptFile(buf, mime, enc) : new Blob([buf], { type: mime })))
      .then((blob) => {
        if (!alive) return;
        obj = URL.createObjectURL(blob);
        setUrl(obj);
      })
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
      if (obj) URL.revokeObjectURL(obj);
    };
  }, [ct, content]);
  return { url, error };
}

/* ---------- голосовое ---------- */
export function VoiceMessage({ content }: { content: Content }) {
  const { url, error } = useMediaBlob(content);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState<number>(
    (content['org.matrix.msc1767.audio']?.duration ?? content.info?.duration ?? 0) / 1000
  );

  const bars = useMemo(() => {
    const w: number[] | undefined = content['org.matrix.msc1767.audio']?.waveform;
    const n = 36;
    if (Array.isArray(w) && w.length) {
      const max = Math.max(...w, 1);
      return Array.from({ length: n }, (_, i) => w[Math.floor((i * w.length) / n)] / max);
    }
    let seed = String(content.body ?? '').length + 7;
    return Array.from({ length: n }, () => {
      seed = (seed * 9301 + 49297) % 233280;
      return 0.25 + (seed / 233280) * 0.75;
    });
  }, [content]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) a.play().catch(() => undefined);
    else a.pause();
  };
  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audioRef.current;
    if (!a || !dur) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = ((e.clientX - r.left) / r.width) * dur;
  };
  const progress = dur ? pos / dur : 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 2px', minWidth: 230, maxWidth: 320 }}>
      <button
        type="button"
        onClick={toggle}
        disabled={!url}
        aria-label={playing ? 'Пауза' : 'Слушать'}
        style={{
          width: 44,
          height: 44,
          borderRadius: '50%',
          border: 'none',
          background: ACCENT,
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          flexShrink: 0,
          opacity: url ? 1 : 0.5,
        }}
      >
        {playing ? (
          <svg width="16" height="16" viewBox="0 0 16 16"><rect x="3" y="2" width="4" height="12" rx="1" fill="#fff" /><rect x="9" y="2" width="4" height="12" rx="1" fill="#fff" /></svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 2.5v11l9.5-5.5z" fill="#fff" /></svg>
        )}
      </button>
      <div style={{ flex: 1 }}>
        <div role="presentation" onClick={seek} style={{ display: 'flex', alignItems: 'center', gap: 2, height: 30, cursor: 'pointer' }}>
          {bars.map((b, i) => (
            <span
              // eslint-disable-next-line react/no-array-index-key
              key={i}
              style={{
                flex: 1,
                height: `${Math.max(12, b * 100)}%`,
                borderRadius: 2,
                background: i / bars.length <= progress ? ACCENT : 'currentColor',
                opacity: i / bars.length <= progress ? 1 : 0.3,
              }}
            />
          ))}
        </div>
        <div style={{ fontSize: 12, opacity: 0.7, marginTop: 2 }}>
          {error ? 'Не удалось загрузить' : fmt(playing || pos > 0 ? pos : dur)}
        </div>
      </div>
      {url && (
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <audio
          ref={audioRef}
          src={url}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setPos(0);
          }}
          onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDur(d);
          }}
          style={{ display: 'none' }}
        />
      )}
    </div>
  );
}

/* ---------- видеокружок ---------- */
const SIZE = 240;
export function CircleVideo({ content }: { content: Content }) {
  const { url, error } = useMediaBlob(content);
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [progress, setProgress] = useState(0);

  // убираем фон «пузыря» вокруг кружка — остаётся честный круг
  useEffect(() => {
    let el = wrapRef.current?.parentElement;
    for (let i = 0; el && i < 6; i += 1) {
      const bg = getComputedStyle(el).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
        el.style.background = 'transparent';
        el.style.boxShadow = 'none';
        el.style.padding = '0';
        Array.from(el.children).forEach((ch) => {
          if (!ch.contains(wrapRef.current) && (ch as HTMLElement).getBoundingClientRect().width < 30) {
            (ch as HTMLElement).style.display = 'none';
          }
        });
        break;
      }
      el = el.parentElement;
    }
  }, []);

  const tap = () => {
    const v = videoRef.current;
    if (!v) return;
    if (!active) {
      v.muted = false;
      v.loop = false;
      v.currentTime = 0;
      v.play().catch(() => undefined);
      setActive(true);
    } else if (v.paused) {
      v.play().catch(() => undefined);
    } else {
      v.pause();
    }
  };
  const reset = () => {
    const v = videoRef.current;
    setActive(false);
    setProgress(0);
    if (v) {
      v.muted = true;
      v.loop = true;
      v.play().catch(() => undefined);
    }
  };

  const r = SIZE / 2 - 4;
  const c = 2 * Math.PI * r;
  return (
    <div ref={wrapRef} className="saturn-circle-wrap" style={{ position: 'relative', width: SIZE, height: SIZE }}>
      <div role="presentation" onClick={tap} style={{ width: SIZE, height: SIZE, borderRadius: '50%', overflow: 'hidden', background: '#1b1636', cursor: 'pointer' }}>
        {url && (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video
            ref={videoRef}
            src={url}
            muted
            loop
            autoPlay
            playsInline
            onTimeUpdate={(e) => active && setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || 1))}
            onEnded={reset}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        )}
        {!url && (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 13 }}>
            {error ? 'Не удалось загрузить' : 'Загрузка…'}
          </div>
        )}
      </div>
      {active && (
        <svg width={SIZE} height={SIZE} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', transform: 'rotate(-90deg)' }}>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="4" />
          <circle cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - progress)} />
        </svg>
      )}
      {!active && url && (
        <div style={{ position: 'absolute', left: 12, bottom: 12, background: 'rgba(0,0,0,.45)', color: '#fff', borderRadius: 10, padding: '2px 8px', fontSize: 12, pointerEvents: 'none' }}>
          🔇 {fmt((content.info?.duration ?? 0) / 1000)}
        </div>
      )}
    </div>
  );
}
