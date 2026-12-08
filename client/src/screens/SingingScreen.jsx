import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Mic,
  Square,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Music,
  Send,
} from 'lucide-react';
import WaveformDisplay from '../components/WaveformDisplay.jsx';
import AudioPlayer from '../components/AudioPlayer.jsx';
import {
  getSupportedAudioMimeType,
  processAndReverseRecording,
  requestMicrophoneStream,
} from '../utils/audioProcessor.js';
import { playRecordTone } from '../utils/soundEffects.js';
import { getSettings } from '../utils/storage.js';

const MAX_SECONDS = 15;

/**
 * Lightweight client-side preview of how progressive hints will mask the title.
 * Actual authoritative hints are always generated and kept on the server.
 */
function previewFirstHint(title) {
  const words = String(title || '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  if (words.length === 0) return '';
  let revealed = false;
  return words
    .map((w) =>
      Array.from(w)
        .map((ch) => {
          if (!/[A-Za-z0-9]/.test(ch)) return ch;
          if (!revealed && words.join('').replace(/[^A-Za-z0-9]/g, '').length > 1) {
            revealed = true;
            return ch.toUpperCase();
          }
          return '_';
        })
        .join(' ')
    )
    .join('   ');
}

export default function SingingScreen({ room, playerId, onSingerStatus, onSubmitSong }) {
  const [step, setStep] = useState('record'); // 'record' | 'entry'
  const [recState, setRecState] = useState('idle'); // 'idle' | 'requesting' | 'recording' | 'recorded'
  const [elapsedMs, setElapsedMs] = useState(0);
  const [micError, setMicError] = useState('');
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [recordedDuration, setRecordedDuration] = useState(0);
  const [liveAnalyser, setLiveAnalyser] = useState(null);

  const [songTitle, setSongTitle] = useState('');
  const [artistName, setArtistName] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const audioCtxRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const startTimeRef = useRef(0);

  const cleanupRecordingHardware = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setLiveAnalyser(null);
  };

  useEffect(() => {
    return () => {
      cleanupRecordingHardware();
    };
  }, []);

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
      playRecordTone(false);
    }
  };

  const handleStartRecording = async () => {
    setMicError('');
    setRecState('requesting');

    try {
      const settings = getSettings();
      const stream = await requestMicrophoneStream(settings.preferredMicId);
      streamRef.current = stream;

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      setLiveAnalyser(analyser);

      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalDurationSec = Math.max(0.1, (performance.now() - startTimeRef.current) / 1000);
        const blobType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: blobType });
        cleanupRecordingHardware();

        if (finalDurationSec < 0.7 || blob.size < 512) {
          setRecState('idle');
          setRecordedBlob(null);
          setMicError('Recording was too short. Please sing for at least 1 second.');
          onSingerStatus('ready');
          return;
        }

        setRecordedBlob(blob);
        setRecordedDuration(Math.min(MAX_SECONDS, Number(finalDurationSec.toFixed(1))));
        setRecState('recorded');
        onSingerStatus('entering_song');
      };

      startTimeRef.current = performance.now();
      setElapsedMs(0);
      setRecordedBlob(null);
      setRecState('recording');
      onSingerStatus('recording');
      playRecordTone(true);

      recorder.start(150);

      timerRef.current = setInterval(() => {
        const ms = performance.now() - startTimeRef.current;
        setElapsedMs(ms);
        if (ms >= MAX_SECONDS * 1000) {
          stopRecording();
        }
      }, 80);
    } catch (err) {
      cleanupRecordingHardware();
      setRecState('idle');
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setMicError(
          'Microphone permission was denied. Please allow microphone access in your browser settings and try again.'
        );
      } else if (err.name === 'NotFoundError') {
        setMicError('No microphone detected. Please connect a microphone and try again.');
      } else {
        setMicError(err.message || 'Could not access microphone.');
      }
    }
  };

  const handleRerecord = () => {
    setRecordedBlob(null);
    setElapsedMs(0);
    setRecordedDuration(0);
    setRecState('idle');
    setStep('record');
    setSubmitError('');
    onSingerStatus('ready');
  };

  const handleSubmitSong = async (e) => {
    e.preventDefault();
    const cleanTitle = songTitle.trim().replace(/\s+/g, ' ');
    if (!cleanTitle) {
      setSubmitError('Please enter the original song name.');
      return;
    }
    if (!recordedBlob) {
      setSubmitError('Please record your singing first.');
      return;
    }

    setSubmitError('');
    setSubmitting(true);
    onSingerStatus('processing');

    try {
      const processed = await processAndReverseRecording(recordedBlob);
      if (processed.durationSec < 0.5) {
        throw new Error('Recorded audio is too short. Please re-record at least 1 second.');
      }

      const [origBuf, revBuf] = await Promise.all([
        processed.originalBlob.arrayBuffer(),
        processed.reversedBlob.arrayBuffer(),
      ]);

      const errMsg = await onSubmitSong({
        roomCode: room.code,
        playerId,
        songTitle: cleanTitle,
        artistName: artistName.trim(),
        durationSec: processed.durationSec,
        originalAudio: origBuf,
        originalMimeType: 'audio/wav',
        reversedAudio: revBuf,
        reversedMimeType: 'audio/wav',
        originalWaveform: processed.originalWaveform,
        reversedWaveform: processed.reversedWaveform,
      });

      if (errMsg) {
        setSubmitError(errMsg);
        setSubmitting(false);
        onSingerStatus('entering_song');
      } else {
        // Clear temporary client recording blob & chunks once submitted
        chunksRef.current = [];
        setRecordedBlob(null);
      }
    } catch (err) {
      setSubmitError(err.message || 'Failed to process and reverse your recording.');
      setSubmitting(false);
      onSingerStatus('entering_song');
    }
  };

  const secondsLeft = Math.max(0, Math.ceil((MAX_SECONDS * 1000 - elapsedMs) / 1000));
  const progressPct = Math.min(100, (elapsedMs / (MAX_SECONDS * 1000)) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6"
    >
      {/* Banner */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-pink-400/35 bg-pink-500/15 px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-pink-200">
          <Mic className="h-3.5 w-3.5" />
          {step === 'record' ? 'Step 1 of 2 • Record Singing' : 'Step 2 of 2 • Song Answer Entry'}
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-pink-300 via-purple-200 to-blue-300 bg-clip-text text-transparent">
          YOUR TURN TO SING!
        </h2>
        <p className="text-sm text-slate-300">
          Sing any song melody clearly into your mic (max 15s).{' '}
          <span className="font-semibold text-amber-300">Do not speak the song title!</span>
        </p>
      </div>

      {step === 'record' ? (
        <div className="space-y-5">
          {/* Status + Timer */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`h-3 w-3 rounded-full ${
                  recState === 'recording'
                    ? 'bg-rose-500 animate-pulse shadow-[0_0_12px_rgba(244,63,94,0.9)]'
                    : recState === 'recorded'
                    ? 'bg-emerald-400'
                    : 'bg-slate-400'
                }`}
              />
              <span className="text-sm font-semibold text-white">
                {recState === 'idle' && 'Ready to record'}
                {recState === 'requesting' && 'Requesting microphone permission...'}
                {recState === 'recording' && 'Recording your singing...'}
                {recState === 'recorded' && `Recording captured (${recordedDuration}s)`}
              </span>
            </div>

            <div className="font-mono text-sm font-bold text-purple-200 bg-slate-950/80 px-3 py-1 rounded-lg border border-white/10">
              {recState === 'recording'
                ? `${secondsLeft}s left`
                : recState === 'recorded'
                ? `${recordedDuration}s / ${MAX_SECONDS}s`
                : `Max ${MAX_SECONDS}s`}
            </div>
          </div>

          {/* Countdown bar when recording */}
          {recState === 'recording' && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-pink-500 via-purple-500 to-blue-500 transition-all duration-100"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          {/* Waveform area */}
          {recState === 'recording' ? (
            <WaveformDisplay isRecording liveAnalyser={liveAnalyser} heightClass="h-28" />
          ) : recState === 'recorded' && recordedBlob ? (
            <AudioPlayer
              blob={recordedBlob}
              title="Preview Original Recording"
              subtitle="Verify your singing before entering the song title"
              accent="emerald"
              fallbackDuration={recordedDuration}
            />
          ) : (
            <div className="flex h-28 flex-col items-center justify-center rounded-2xl border border-dashed border-purple-400/30 bg-slate-950/50 text-center px-4">
              <Sparkles className="h-6 w-6 text-purple-400 mb-1.5" />
              <p className="text-sm text-slate-300">
                Press <span className="font-bold text-white">Start Recording</span> and sing a memorable part of your song!
              </p>
            </div>
          )}

          {micError && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{micError}</span>
            </div>
          )}

          {/* Recording Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {recState !== 'recording' && (
              <button
                type="button"
                onClick={handleStartRecording}
                disabled={recState === 'requesting'}
                className="relative inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-purple-600 px-6 py-4 text-base font-extrabold text-white shadow-xl shadow-rose-500/30 transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Mic className="h-5 w-5" />
                {recState === 'recorded' ? 'Record New Take' : 'Start Recording'}
              </button>
            )}

            {recState === 'recording' && (
              <button
                type="button"
                onClick={stopRecording}
                className="relative inline-flex items-center gap-2.5 rounded-2xl bg-slate-100 px-7 py-4 text-base font-extrabold text-slate-950 shadow-xl transition hover:bg-white cursor-pointer"
              >
                <span className="h-3 w-3 rounded-sm bg-rose-600" />
                <Square className="h-4 w-4 fill-current text-rose-600" />
                Stop Recording
              </button>
            )}

            {recState === 'recorded' && (
              <>
                <button
                  type="button"
                  onClick={handleRerecord}
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-slate-800/80 px-5 py-4 text-sm font-bold text-slate-200 hover:bg-slate-700 transition cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Re-record
                </button>

                <button
                  type="button"
                  onClick={() => setStep('entry')}
                  className="neon-btn-primary inline-flex items-center gap-2 rounded-2xl px-6 py-4 text-base font-extrabold text-white cursor-pointer"
                >
                  Continue to Song Answer
                  <ArrowRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        /* Step 2: Song Answer Entry Screen */
        <form onSubmit={handleSubmitSong} className="space-y-5">
          {recordedBlob && (
            <AudioPlayer
              blob={recordedBlob}
              title="Original Singing Preview"
              subtitle={`Duration: ${recordedDuration}s — will be reversed automatically on submit`}
              accent="purple"
              fallbackDuration={recordedDuration}
            />
          )}

          <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/65 p-5">
            <div className="space-y-2">
              <label htmlFor="song-title-input" className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                Original Song Name <span className="text-pink-400">*</span>
              </label>
              <div className="relative">
                <Music className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-400" />
                <input
                  id="song-title-input"
                  type="text"
                  required
                  maxLength={120}
                  autoFocus
                  value={songTitle}
                  onChange={(e) => {
                    setSongTitle(e.target.value);
                    if (submitError) setSubmitError('');
                  }}
                  placeholder="e.g., Shape of You"
                  className="w-full rounded-xl border border-white/15 bg-slate-950/80 py-3.5 pl-10 pr-4 text-white placeholder-slate-500 focus:border-pink-500 focus:outline-none focus:ring-2 focus:ring-pink-500/30"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="artist-name-input" className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                Artist Name <span className="text-slate-500">(optional)</span>
              </label>
              <input
                id="artist-name-input"
                type="text"
                maxLength={80}
                value={artistName}
                onChange={(e) => setArtistName(e.target.value)}
                placeholder="e.g., Ed Sheeran"
                className="w-full rounded-xl border border-white/15 bg-slate-950/80 px-4 py-3 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            {songTitle.trim() && (
              <div className="rounded-xl border border-purple-400/25 bg-purple-500/10 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Auto-Hint Preview (Hidden until guesser uses hints)
                </div>
                <div className="font-mono text-sm font-bold tracking-wider text-white">
                  {previewFirstHint(songTitle)}
                </div>
              </div>
            )}
          </div>

          {submitError && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-sm text-rose-200">
              {submitError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setStep('record')}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-slate-800/80 px-5 py-3.5 text-sm font-bold text-slate-200 hover:bg-slate-700 transition cursor-pointer disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back / Re-record
            </button>

            <button
              type="submit"
              disabled={submitting || !songTitle.trim()}
              className="neon-btn-primary inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-2xl px-7 py-4 text-base font-extrabold text-white cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Reversing Audio & Sending...
                </>
              ) : (
                <>
                  <Send className="h-5 w-5" />
                  Submit Song
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </motion.div>
  );
}
