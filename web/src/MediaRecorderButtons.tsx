/*
Сатурн: запись голосовых сообщений и видеокружков прямо из поля ввода.
Запись остаётся на устройстве, пока пользователь не нажмёт «Отправить»;
в зашифрованных комнатах файл шифруется так же, как любой другой.
SPDX-License-Identifier: AGPL-3.0-only
*/
import React, { useEffect, useRef, useState } from 'react';
import { Box, Icon, IconButton, Icons, Text } from 'folds';
import { useClient } from '../../hooks/useClient';
import { useRoom } from '../../hooks/useRoom';
import { useSendLocalMessage } from './hooks/useSendMessage';
import { LocalMessage } from '../../../client/room/local-event';
import { MessageEvent } from '../../../types/matrix/room';
import { encryptFile } from '../../utils/matrix';

type Mode = 'voice' | 'video';

const pickMime = (mode: Mode): string => {
  const list =
    mode === 'voice'
      ? ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm']
      : ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'];
  if (typeof MediaRecorder === 'undefined') return '';
  return list.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
};

const extFor = (mime: string) => {
  if (mime.includes('mp4')) return mime.startsWith('audio') ? 'm4a' : 'mp4';
  if (mime.includes('ogg')) return 'ogg';
  return 'webm';
};

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const MAX_SECONDS: Record<Mode, number> = { voice: 600, video: 60 };

export function MediaRecorderButtons({ onFile }: { onFile?: (file: File) => void }) {
  const ct = useClient();
  const roomId = useRoom();
  const sendLocalMessage = useSendLocalMessage();
  const [sending, setSending] = useState(false);
  const startedAt = useRef(0);
  const waveRef = useRef<number[]>([]);
  const audioCtxRef = useRef<AudioContext>();

  // отправка сразу после записи — как в привычных мессенджерах
  const sendNow = async (blob: Blob, name: string, m: Mode, durationMs: number, waveform: number[]) => {
    setSending(true);
    try {
      const encrypted = !!(ct as any).encryptedRooms?.read?.has?.(roomId);
      let body: Blob = blob;
      let encInfo: any;
      if (encrypted) {
        const r = await encryptFile(new File([blob], name, { type: blob.type }));
        body = r.file;
        encInfo = r.encInfo;
      }
      const up = await fetch(
        `${ct.session.baseUrl}/_matrix/media/v3/upload?filename=${encodeURIComponent(name)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${ct.session.accessToken}`,
            'Content-Type': encrypted ? 'application/octet-stream' : blob.type,
          },
          body,
        }
      );
      if (!up.ok) throw new Error('upload');
      const mxc = (await up.json()).content_uri;
      const info = { mimetype: blob.type, size: blob.size, duration: durationMs };
      const content: Record<string, any> =
        m === 'voice'
          ? {
              msgtype: 'm.audio',
              body: 'Голосовое сообщение',
              filename: name,
              info,
              'org.matrix.msc3245.voice': {},
              'org.matrix.msc1767.audio': { duration: durationMs, waveform },
            }
          : {
              msgtype: 'm.video',
              body: 'Кружок',
              filename: name,
              info: { ...info, w: 480, h: 480 },
              'ru.saturn.circle': true,
            };
      if (encInfo) content.file = { ...encInfo, url: mxc };
      else content.url = mxc;
      sendLocalMessage(new LocalMessage(roomId, MessageEvent.RoomMessage, content as never));
    } catch {
      setError('Не удалось отправить. Проверьте связь.');
      if (onFile) onFile(new File([blob], name, { type: blob.type }));
    } finally {
      setSending(false);
    }
  };

  const [mode, setMode] = useState<Mode | undefined>();
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string>();
  const recRef = useRef<MediaRecorder>();
  const streamRef = useRef<MediaStream>();
  const chunksRef = useRef<Blob[]>([]);
  const cancelRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rafRef = useRef<number>();

  const cleanup = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = undefined;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = undefined;
    recRef.current = undefined;
    setMode(undefined);
    setSeconds(0);
  };

  useEffect(() => () => cleanup(), []);

  useEffect(() => {
    if (!mode) return undefined;
    const id = window.setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= MAX_SECONDS[mode]) recRef.current?.stop();
        return s + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  const start = async (m: Mode) => {
    setError(undefined);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Браузер не поддерживает запись');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        m === 'voice'
          ? { audio: { echoCancellation: true, noiseSuppression: true } }
          : {
              audio: true,
              video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
            }
      );
      streamRef.current = stream;
      startedAt.current = Date.now();
      waveRef.current = [];
      if (m === 'voice') {
        try {
          const AC = window.AudioContext || (window as any).webkitAudioContext;
          const ac: AudioContext = new AC();
          audioCtxRef.current = ac;
          const an = ac.createAnalyser();
          an.fftSize = 512;
          ac.createMediaStreamSource(stream).connect(an);
          const buf = new Uint8Array(an.fftSize);
          const sample = () => {
            if (!audioCtxRef.current) return;
            an.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i += 1) sum += ((buf[i] - 128) / 128) ** 2;
            waveRef.current.push(Math.min(1024, Math.round(Math.sqrt(sum / buf.length) * 4096)));
            window.setTimeout(sample, 100);
          };
          sample();
        } catch {
          /* без волны */
        }
      }
      const mime = pickMime(m);
      let recStream: MediaStream = stream;
      if (m === 'video') {
        // Камера телефона снимает вертикально — режем центр в квадрат 480×480,
        // чтобы кружок был ровным, а не вытянутым
        const cam = document.createElement('video');
        cam.muted = true;
        cam.playsInline = true;
        cam.srcObject = stream;
        await cam.play();
        const cv = document.createElement('canvas');
        cv.width = 480;
        cv.height = 480;
        const g = cv.getContext('2d');
        const tick = () => {
          const vw = cam.videoWidth;
          const vh = cam.videoHeight;
          if (g && vw && vh) {
            const side = Math.min(vw, vh);
            g.drawImage(cam, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, 480, 480);
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
        const canvasStream = (cv as HTMLCanvasElement & { captureStream: (fps: number) => MediaStream }).captureStream(30);
        stream.getAudioTracks().forEach((t) => canvasStream.addTrack(t));
        recStream = canvasStream;
      }
      const rec = new MediaRecorder(recStream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      cancelRef.current = false;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const type = rec.mimeType || mime || (m === 'voice' ? 'audio/webm' : 'video/webm');
        const blob = new Blob(chunksRef.current, { type });
        const stamp = new Date().toLocaleString('ru-RU').replace(/[:/., ]+/g, '-');
        const name = `${m === 'voice' ? 'Голосовое' : 'Кружок'}-${stamp}.${extFor(type)}`;
        recStream.getTracks().forEach((t) => t.stop());
        const durationMs = Date.now() - startedAt.current;
        const wave = waveRef.current.slice();
        audioCtxRef.current?.close().catch(() => undefined);
        audioCtxRef.current = undefined;
        if (!cancelRef.current && blob.size > 0) sendNow(blob, name, m, durationMs, wave);
        cleanup();
      };
      recRef.current = rec;
      rec.start(250);
      setMode(m);
      if (m === 'video' && videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setError('Нет доступа к микрофону или камере');
      cleanup();
    }
  };

  useEffect(() => {
    if (mode === 'video' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => undefined);
    }
  }, [mode]);

  const stop = () => recRef.current?.stop();
  const cancel = () => {
    cancelRef.current = true;
    recRef.current?.stop();
  };

  if (mode) {
    return (
      <Box alignItems="Center" gap="200">
        {mode === 'video' && (
          <video
            ref={videoRef}
            muted
            playsInline
            style={{
              position: 'fixed',
              bottom: 96,
              left: '50%',
              transform: 'translateX(-50%) scaleX(-1)',
              width: 220,
              height: 220,
              borderRadius: '50%',
              objectFit: 'cover',
              boxShadow: '0 8px 32px rgba(0,0,0,.35)',
              border: '4px solid #7C4DFF',
              zIndex: 1000,
              background: '#000',
            }}
          />
        )}
        <span
          style={{
            width: 10,
            height: 10,
            borderRadius: '50%',
            background: '#e53935',
            animation: 'saturnPulse 1s infinite',
          }}
        />
        <style>{'@keyframes saturnPulse{0%,100%{opacity:1}50%{opacity:.25}}'}</style>
        <Text size="T300">{fmt(seconds)}</Text>
        <IconButton onClick={cancel} variant="SurfaceVariant" size="300" radii="300" aria-label="Отменить запись">
          <Icon src={Icons.Cross} />
        </IconButton>
        <IconButton onClick={stop} variant="Primary" size="300" radii="300" aria-label="Готово">
          <Icon src={Icons.Check} />
        </IconButton>
      </Box>
    );
  }

  return (
    <>
      {sending && (
        <Text size="T200" style={{ opacity: 0.7 }}>
          Отправка…
        </Text>
      )}
      {error && (
        <Text size="T200" style={{ color: '#e53935' }}>
          {error}
        </Text>
      )}
      <IconButton
        onClick={() => start('video')}
        variant="SurfaceVariant"
        size="300"
        radii="300"
        aria-label="Видеокружок"
        title="Видеокружок"
      >
        <Icon src={Icons.VideoCamera} />
      </IconButton>
      <IconButton
        onClick={() => start('voice')}
        variant="SurfaceVariant"
        size="300"
        radii="300"
        aria-label="Голосовое сообщение"
        title="Голосовое сообщение"
      >
        <Icon src={Icons.Mic} />
      </IconButton>
    </>
  );
}
