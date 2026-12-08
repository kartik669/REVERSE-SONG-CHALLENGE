import { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Volume2, Loader2 } from 'lucide-react';
import WaveformDisplay from './WaveformDisplay.jsx';
import { apiUrl } from '../utils/config.js';

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export default function AudioPlayer({
  srcUrl = '',
  blob = null,
  playerId = '',
  peaks = [],
  title = 'Audio Track',
  subtitle = '',
  accent = 'purple',
  fallbackDuration = 0,
  preserveOnServerDelete = false,
  onPlaybackEnded = null,
}) {
  const audioRef = useRef(null);
  const objectUrlRef = useRef('');
  const onPlaybackEndedRef = useRef(onPlaybackEnded);
  onPlaybackEndedRef.current = onPlaybackEnded;

  const [objectUrl, setObjectUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(fallbackDuration || 0);

  useEffect(() => {
    let cancelled = false;

    const releaseCurrentObjectUrl = () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = '';
      }
    };

    async function loadAudio() {
      // If server cleaned up files after replay while still on ResultScreen, retain loaded blob until unmount
      if (!srcUrl && !blob && preserveOnServerDelete && objectUrlRef.current) {
        return;
      }

      setError('');
      setIsPlaying(false);
      setCurrentTime(0);

      if (blob) {
        releaseCurrentObjectUrl();
        const activeBlobUrl = URL.createObjectURL(blob);
        objectUrlRef.current = activeBlobUrl;
        setObjectUrl(activeBlobUrl);
        return;
      }

      if (!srcUrl) {
        releaseCurrentObjectUrl();
        setObjectUrl('');
        return;
      }

      setLoading(true);
      try {
        const res = await fetch(apiUrl(srcUrl), {
          headers: playerId ? { 'x-player-id': playerId } : {},
          cache: 'no-store',
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || 'Could not load audio recording.');
        }
        const fetchedBlob = await res.blob();
        if (cancelled) return;
        releaseCurrentObjectUrl();
        const activeBlobUrl = URL.createObjectURL(fetchedBlob);
        objectUrlRef.current = activeBlobUrl;
        setObjectUrl(activeBlobUrl);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Audio failed to load.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadAudio();

    return () => {
      cancelled = true;
    };
  }, [srcUrl, blob, playerId, preserveOnServerDelete]);

  // Release HTMLAudioElement decoded media buffer immediately on unmount
  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = '';
      }
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
      onPlaybackEndedRef.current?.();
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    return () => {
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
    };
  }, [objectUrl]);

  const handlePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !objectUrl) return;
    try {
      await audio.play();
    } catch {
      setError('Click Play again to start audio playback.');
    }
  };

  const handlePause = () => {
    audioRef.current?.pause();
  };

  const handleReplay = async () => {
    const audio = audioRef.current;
    if (!audio || !objectUrl) return;
    audio.currentTime = 0;
    setCurrentTime(0);
    try {
      await audio.play();
    } catch {
      setError('Unable to replay audio.');
    }
  };

  const handleSeek = (ratio) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500/30 to-pink-500/30 border border-purple-400/30">
            <Volume2 className="h-4 w-4 text-pink-300" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-white">{title}</div>
            {subtitle && <div className="truncate text-xs text-slate-400">{subtitle}</div>}
          </div>
        </div>
        <div className="shrink-0 font-mono text-xs text-slate-300 bg-slate-950/80 px-2.5 py-1 rounded-lg border border-white/10">
          {formatTime(currentTime)} / {formatTime(duration || fallbackDuration)}
        </div>
      </div>

      {objectUrl && <audio ref={audioRef} src={objectUrl} preload="auto" />}

      {loading ? (
        <div className="flex h-20 items-center justify-center gap-2 rounded-2xl bg-slate-950/60 border border-white/10 text-sm text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
          Loading audio recording...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      ) : (
        <WaveformDisplay
          peaks={peaks}
          progress={progress}
          isPlaying={isPlaying}
          accent={accent}
          heightClass="h-20"
          onSeek={handleSeek}
        />
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handlePlay}
          disabled={!objectUrl || loading || isPlaying}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-purple-500/25 transition hover:brightness-110 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
        >
          <Play className="h-4 w-4 fill-current" />
          Play
        </button>

        <button
          type="button"
          onClick={handlePause}
          disabled={!objectUrl || loading || !isPlaying}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-800/80 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:bg-slate-700/80 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
        >
          <Pause className="h-4 w-4" />
          Pause
        </button>

        <button
          type="button"
          onClick={handleReplay}
          disabled={!objectUrl || loading}
          className="inline-flex items-center gap-2 rounded-xl border border-blue-400/30 bg-blue-500/15 px-4 py-2 text-sm font-semibold text-blue-200 transition hover:bg-blue-500/25 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
        >
          <RotateCcw className="h-4 w-4" />
          Replay
        </button>
      </div>
    </div>
  );
}
