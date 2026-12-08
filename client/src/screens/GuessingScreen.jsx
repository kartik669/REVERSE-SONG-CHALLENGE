import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Headphones,
  Lightbulb,
  Send,
  Loader2,
  Mic,
  AlertCircle,
  Lock,
} from 'lucide-react';
import AudioPlayer from '../components/AudioPlayer.jsx';
import { playHintSound } from '../utils/soundEffects.js';

export default function GuessingScreen({
  room,
  playerId,
  onUseHint,
  onSubmitAnswer,
}) {
  const [answer, setAnswer] = useState('');
  const [hintLoading, setHintLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const round = room.round;
  const singer = room.players.find((p) => p.playerId === round.singerId);
  const hintsUsed = round.hintsUsed || 0;
  const maxHints = round.maxHints ?? 0;
  const hintDeduction = round.hintDeduction || 0;
  const unlockedHints = round.unlockedHints || [];
  const latestHint = unlockedHints[unlockedHints.length - 1] || null;
  const canUseHint = hintsUsed < maxHints && !hintLoading && !submitting;

  const handleHintClick = async () => {
    if (!canUseHint) return;
    setHintLoading(true);
    setError('');
    const errMsg = await onUseHint(hintsUsed + 1);
    setHintLoading(false);
    if (errMsg) {
      setError(errMsg);
    } else {
      playHintSound();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = answer.trim();
    if (!clean) {
      setError('Please enter your song guess before submitting.');
      return;
    }
    setError('');
    setSubmitting(true);
    const errMsg = await onSubmitAnswer(clean);
    if (errMsg) {
      setError(errMsg);
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6"
    >
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/35 bg-blue-500/15 px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-blue-200">
          <Headphones className="h-3.5 w-3.5" />
          Reversed Audio Challenge
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-blue-300 via-purple-200 to-pink-300 bg-clip-text text-transparent">
          GUESS THE SONG!
        </h2>
        <div className="inline-flex items-center gap-2 text-sm text-slate-300">
          <Mic className="h-4 w-4 text-pink-400" />
          Sung by <span className="font-bold text-white">{singer?.name}</span>
        </div>
      </div>

      {/* Reversed Audio Player */}
      <AudioPlayer
        srcUrl={round.reversedAudioUrl}
        playerId={playerId}
        peaks={round.reversedWaveform}
        title="Reversed Singing Recording"
        subtitle="Listen as many times as you like!"
        accent="purple"
        fallbackDuration={round.durationSec}
      />

      {/* Hint Reveal System */}
      <div className="rounded-2xl border border-amber-400/25 bg-slate-900/75 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/30">
              <Lightbulb className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Song Title Hints</div>
              <div className="text-xs text-slate-400">
                Reveals letters of the actual song title (-5 pts each)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-slate-950/80 px-2.5 py-1 text-xs font-semibold text-slate-300 border border-white/10">
              Hints: {hintsUsed} / {maxHints}
            </span>
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-bold border ${
                hintDeduction > 0
                  ? 'border-rose-400/30 bg-rose-500/15 text-rose-300'
                  : 'border-white/10 bg-slate-950/80 text-slate-400'
              }`}
            >
              Deduction: -{hintDeduction} pts
            </span>
          </div>
        </div>

        {/* Masked Hint Display */}
        {latestHint ? (
          <div className="rounded-xl border border-amber-400/30 bg-slate-950/85 p-4 text-center space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Hint {latestHint.level}: {latestHint.label}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 py-1">
              {latestHint.wordTokens ? (
                latestHint.wordTokens.map((wordSlots, wIdx) => (
                  <div key={wIdx} className="inline-flex items-center gap-1">
                    {wordSlots.map((slot, cIdx) => (
                      <span
                        key={cIdx}
                        className={`inline-flex h-8 min-w-[1.6rem] items-center justify-center rounded-md px-1 font-mono text-base font-black ${
                          slot.isPunctuation
                            ? 'text-slate-400'
                            : slot.revealed
                            ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                            : 'bg-slate-800/90 text-slate-500 border border-white/10'
                        }`}
                      >
                        {slot.char}
                      </span>
                    ))}
                  </div>
                ))
              ) : (
                <div className="font-mono text-lg font-extrabold tracking-widest text-amber-200">
                  {latestHint.maskedText}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-slate-950/50 py-4 text-xs text-slate-400">
            <Lock className="h-3.5 w-3.5" />
            No hints used yet — guess without hints to earn the full +20 pts!
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleHintClick}
            disabled={!canUseHint}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
          >
            {hintLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Unlocking Hint...
              </>
            ) : hintsUsed >= maxHints ? (
              <>
                <Lightbulb className="h-4 w-4" />
                {maxHints === 0 ? 'Title Too Short for Hints' : 'Maximum Hints Used'}
              </>
            ) : (
              <>
                <Lightbulb className="h-4 w-4" />
                Use Hint {hintsUsed + 1} (-5 pts)
              </>
            )}
          </button>

          <div className="text-xs text-slate-400">
            Potential reward if correct:{' '}
            <span className="font-bold text-emerald-300">+{Math.max(0, 20 - hintDeduction)} pts</span>
          </div>
        </div>
      </div>

      {/* Answer Submission */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="guess-answer-input" className="block text-xs font-bold uppercase tracking-wider text-slate-300">
            Enter Original Song Title
          </label>
          <input
            id="guess-answer-input"
            type="text"
            maxLength={120}
            value={answer}
            onChange={(e) => {
              setAnswer(e.target.value);
              if (error) setError('');
            }}
            placeholder="Type the song name..."
            className="w-full rounded-xl border border-white/15 bg-slate-950/85 px-4 py-4 text-base text-white placeholder-slate-500 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30"
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-sm text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !answer.trim()}
          className="neon-btn-primary flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-lg font-extrabold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {submitting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              Checking Answer...
            </>
          ) : (
            <>
              <Send className="h-5 w-5" />
              Submit Answer
            </>
          )}
        </button>
      </form>
    </motion.div>
  );
}
