import { getSettings } from './storage.js';

let sharedCtx = null;

function getCtx() {
  if (!getSettings().sfxEnabled) return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(ctx, freq, startOffset, duration, type = 'sine', peakGain = 0.14) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playWinFanfare() {
  const ctx = getCtx();
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
  notes.forEach((freq, idx) => {
    playTone(ctx, freq, idx * 0.09, 0.32, 'triangle', 0.16);
  });
}

export function playWrongSound() {
  const ctx = getCtx();
  if (!ctx) return;
  const notes = [311.13, 293.66, 277.18, 246.94];
  notes.forEach((freq, idx) => {
    playTone(ctx, freq, idx * 0.16, idx === 3 ? 0.45 : 0.18, 'sawtooth', 0.08);
  });
}

export function playHintSound() {
  const ctx = getCtx();
  if (!ctx) return;
  playTone(ctx, 880, 0, 0.14, 'sine', 0.1);
  playTone(ctx, 1174.66, 0.08, 0.22, 'sine', 0.1);
}

export function playMatchWinFanfare() {
  const ctx = getCtx();
  if (!ctx) return;
  const sequence = [
    [523.25, 0, 0.15],
    [659.25, 0.12, 0.15],
    [783.99, 0.24, 0.15],
    [1046.5, 0.36, 0.4],
    [783.99, 0.56, 0.15],
    [1046.5, 0.7, 0.55],
  ];
  for (const [freq, offset, dur] of sequence) {
    playTone(ctx, freq, offset, dur, 'triangle', 0.17);
  }
}

export function playRecordTone(isStart = true) {
  const ctx = getCtx();
  if (!ctx) return;
  if (isStart) {
    playTone(ctx, 660, 0, 0.1, 'sine', 0.1);
    playTone(ctx, 880, 0.09, 0.12, 'sine', 0.1);
  } else {
    playTone(ctx, 660, 0, 0.12, 'sine', 0.1);
  }
}
