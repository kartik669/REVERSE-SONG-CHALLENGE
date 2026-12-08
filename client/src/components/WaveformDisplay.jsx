import { useEffect, useRef } from 'react';

/**
 * Renders either a real-time microphone analyser waveform OR an interactive playback waveform.
 */
export default function WaveformDisplay({
  peaks = [],
  progress = 0,
  isPlaying = false,
  liveAnalyser = null,
  isRecording = false,
  accent = 'purple',
  heightClass = 'h-20',
  onSeek = null,
}) {
  const canvasRef = useRef(null);

  // Live microphone analyser canvas mode
  useEffect(() => {
    if (!isRecording || !liveAnalyser) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dataArray = new Uint8Array(liveAnalyser.frequencyBinCount);
    let rafId = null;

    function renderLive() {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      liveAnalyser.getByteFrequencyData(dataArray);
      const barCount = 48;
      const step = Math.max(1, Math.floor(dataArray.length / barCount));
      const gap = 4 * dpr;
      const barW = Math.max(2 * dpr, (w - gap * (barCount - 1)) / barCount);

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#a855f7');
      grad.addColorStop(0.5, '#ec4899');
      grad.addColorStop(1, '#3b82f6');

      for (let i = 0; i < barCount; i++) {
        let sum = 0;
        for (let j = 0; j < step; j++) {
          sum += dataArray[i * step + j] || 0;
        }
        const norm = Math.max(0.08, Math.min(1, sum / (step * 255)));
        const barH = Math.max(6 * dpr, norm * (h * 0.88));
        const x = i * (barW + gap);
        const y = (h - barH) / 2;

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, barW / 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(renderLive);
    }

    rafId = requestAnimationFrame(renderLive);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isRecording, liveAnalyser]);

  if (isRecording && liveAnalyser) {
    return (
      <div className={`w-full overflow-hidden rounded-2xl bg-slate-950/60 p-3 border border-fuchsia-500/25 ${heightClass}`}>
        <canvas ref={canvasRef} className="h-full w-full" />
      </div>
    );
  }

  const bars = peaks && peaks.length > 0 ? peaks : Array.from({ length: 56 }, (_, i) => 0.2 + 0.4 * Math.abs(Math.sin(i * 0.45)));

  const colorMap = {
    purple: {
      active: 'bg-gradient-to-t from-purple-500 via-pink-500 to-blue-400 shadow-[0_0_8px_rgba(236,72,153,0.45)]',
      idle: 'bg-slate-700/70',
    },
    emerald: {
      active: 'bg-gradient-to-t from-emerald-500 via-teal-400 to-cyan-300 shadow-[0_0_8px_rgba(16,185,129,0.45)]',
      idle: 'bg-slate-700/70',
    },
    amber: {
      active: 'bg-gradient-to-t from-amber-500 via-orange-400 to-yellow-300 shadow-[0_0_8px_rgba(245,158,11,0.45)]',
      idle: 'bg-slate-700/70',
    },
  };

  const palette = colorMap[accent] || colorMap.purple;

  const handleClick = (e) => {
    if (!onSeek) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio);
  };

  return (
    <div
      onClick={handleClick}
      role={onSeek ? 'slider' : undefined}
      aria-label={onSeek ? 'Audio waveform progress' : 'Audio waveform'}
      aria-valuenow={onSeek ? Math.round(progress * 100) : undefined}
      className={`flex w-full items-center gap-[3px] rounded-2xl bg-slate-950/65 px-3 py-2.5 border border-white/10 ${heightClass} ${
        onSeek ? 'cursor-pointer' : ''
      }`}
    >
      {bars.map((amp, idx) => {
        const barRatio = (idx + 1) / bars.length;
        const isPassed = barRatio <= progress;
        const pulseScale = isPlaying && isPassed ? 1 + 0.12 * Math.sin(Date.now() * 0.015 + idx) : 1;
        const pct = Math.max(12, Math.min(100, Math.round(amp * 100 * pulseScale)));
        return (
          <div
            key={idx}
            style={{ height: `${pct}%` }}
            className={`flex-1 rounded-full transition-all duration-150 ${
              isPassed || (isPlaying && progress === 0) ? palette.active : palette.idle
            }`}
          />
        );
      })}
    </div>
  );
}
