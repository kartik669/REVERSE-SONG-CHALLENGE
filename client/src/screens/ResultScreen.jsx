import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Trophy,
  Star,
  Sparkles,
  ArrowRight,
  Music,
  Frown,
  Loader2,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import ConfettiOverlay from '../components/ConfettiOverlay.jsx';
import AudioPlayer from '../components/AudioPlayer.jsx';
import { playWinFanfare, playWrongSound } from '../utils/soundEffects.js';
import { getSettings } from '../utils/storage.js';

function AnimatedCounter({ target }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let raf = null;
    const start = performance.now();
    const duration = 850;
    const from = 0;

    function tick(now) {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (target - from) * eased));
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      }
    }
    raf = requestAnimationFrame(tick);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [target]);

  return <span>{display}</span>;
}

export default function ResultScreen({
  room,
  myPlayerId,
  onNextRound,
  onReplayFinished,
}) {
  const [advancing, setAdvancing] = useState(false);

  const round = room.round;
  const [cachedWaveform, setCachedWaveform] = useState(() => round.originalWaveform || []);
  useEffect(() => {
    if (round.originalWaveform && round.originalWaveform.length > 0) {
      setCachedWaveform(round.originalWaveform);
    }
  }, [round.originalWaveform]);
  const singer = room.players.find((p) => p.playerId === round.singerId);
  const guesser = room.players.find((p) => p.playerId === round.guesserId);
  const amIGuesser = round.guesserId === myPlayerId;
  const isCorrect = Boolean(round.isCorrect);
  const outcome = round.outcome || {};
  const isFinalRound = room.currentRound >= room.maxRounds;
  const animationsOn = getSettings().animationsEnabled;

  useEffect(() => {
    if (isCorrect) {
      playWinFanfare();
    } else {
      playWrongSound();
    }
  }, [round.roundNumber, isCorrect]);

  const handleAdvance = async () => {
    setAdvancing(true);
    await onNextRound();
    setAdvancing(false);
  };

  return (
    <div className="space-y-6">
      {isCorrect && <ConfettiOverlay active durationMs={5200} />}

      {/* Win / Loss Animation Header Card */}
      <motion.div
        initial={animationsOn ? { opacity: 0, scale: 0.94 } : false}
        animate={animationsOn ? { opacity: 1, scale: 1 } : false}
        className={`glass-panel relative overflow-hidden rounded-3xl p-6 sm:p-8 text-center space-y-5 ${
          isCorrect
            ? 'border-emerald-400/45'
            : `border-rose-500/45 ${animationsOn ? 'animate-shake-smooth' : ''}`
        }`}
      >
        {isCorrect ? (
          <>
            {/* Animated floating stars + golden trophy */}
            <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
              {animationsOn && (
                <>
                  <motion.div
                    animate={{ rotate: 360, scale: [1, 1.2, 1] }}
                    transition={{ duration: 4, repeat: Infinity }}
                    className="absolute -left-5 top-2 text-amber-300"
                  >
                    <Star className="h-6 w-6 fill-current" />
                  </motion.div>
                  <motion.div
                    animate={{ rotate: -360, scale: [1, 1.25, 1] }}
                    transition={{ duration: 3.5, repeat: Infinity }}
                    className="absolute -right-5 top-3 text-yellow-300"
                  >
                    <Sparkles className="h-6 w-6" />
                  </motion.div>
                  <motion.div
                    animate={{ y: [-4, 4, -4] }}
                    transition={{ duration: 2, repeat: Infinity }}
                    className="absolute -bottom-2 -right-3 text-emerald-300"
                  >
                    <Star className="h-5 w-5 fill-current" />
                  </motion.div>
                </>
              )}

              <motion.div
                initial={animationsOn ? { scale: 0, rotate: -20 } : false}
                animate={animationsOn ? { scale: 1, rotate: 0 } : false}
                transition={{ type: 'spring', stiffness: 220, damping: 14 }}
                className="flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-300 via-yellow-500 to-orange-500 text-slate-950 shadow-[0_0_40px_rgba(250,204,21,0.5)]"
              >
                <Trophy className="h-12 w-12" />
              </motion.div>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-display text-3xl sm:text-5xl font-black tracking-tight text-emerald-400 neon-text-green">
                CORRECT ANSWER!
              </h2>
              <p className="font-display text-lg sm:text-2xl font-extrabold text-emerald-200">
                {amIGuesser ? 'YOU GUESSED IT!' : `${guesser?.name} GUESSED IT!`}
              </p>
            </div>

            {/* Animated Score Counter */}
            <div className="mx-auto flex flex-wrap items-center justify-center gap-4 pt-1">
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-5 py-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                  {guesser?.name} Earned
                </div>
                <div className="font-display text-3xl font-black text-emerald-300">
                  +<AnimatedCounter target={outcome.guesserNetChange ?? 20} /> pts
                </div>
                <div className="text-xs text-emerald-200/80">
                  (+20 guess {round.hintDeduction > 0 ? `- ${round.hintDeduction} hints` : '• no hints'})
                </div>
              </div>

              <div className="rounded-2xl border border-purple-400/30 bg-purple-500/15 px-5 py-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-purple-200">
                  {singer?.name} Earned
                </div>
                <div className="font-display text-3xl font-black text-purple-300">
                  +<AnimatedCounter target={outcome.singerPointsEarned ?? 10} /> pts
                </div>
                <div className="text-xs text-purple-200/80">Valid Singing Challenge</div>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Wrong Answer Animation */}
            <motion.div
              animate={animationsOn ? { rotate: [-6, 6, -4, 4, 0] } : false}
              transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1.5 }}
              className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-rose-500/30 to-orange-500/20 text-rose-300 border border-rose-500/45 shadow-[0_0_35px_rgba(244,63,94,0.3)]"
            >
              <Frown className="h-12 w-12" />
            </motion.div>

            <div className="space-y-1.5">
              <h2 className="font-display text-3xl sm:text-5xl font-black tracking-tight text-rose-400 neon-text-red">
                WRONG ANSWER!
              </h2>
              <p className="text-sm sm:text-base text-rose-200/90">
                Nice try — nobody reverses vocals cleanly on the first go!
              </p>
            </div>

            <div className="mx-auto flex flex-wrap items-center justify-center gap-4 pt-1">
              <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-5 py-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-200">
                  {guesser?.name} Guessing Pts
                </div>
                <div className="font-display text-2xl font-black text-rose-300">
                  0 pts
                </div>
                {round.hintDeduction > 0 && (
                  <div className="text-xs text-rose-200/80">Hints deducted: -{round.hintDeduction} pts</div>
                )}
              </div>

              <div className="rounded-2xl border border-purple-400/30 bg-purple-500/15 px-5 py-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-purple-200">
                  {singer?.name} Earned
                </div>
                <div className="font-display text-2xl font-black text-purple-300">
                  +{outcome.singerPointsEarned ?? 10} pts
                </div>
                <div className="text-xs text-purple-200/80">Valid Singing Challenge</div>
              </div>
            </div>
          </>
        )}

        {/* Answer Comparison Box */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left pt-2">
          <div className="rounded-2xl border border-white/10 bg-slate-950/65 p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              {isCorrect ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <XCircle className="h-4 w-4 text-rose-400" />
              )}
              {guesser?.name}&apos;s Submitted Answer
            </div>
            <div className="mt-1 font-display text-lg font-bold text-white">
              &ldquo;{round.submittedAnswer}&rdquo;
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <Music className="h-4 w-4" />
              Correct Song Title
            </div>
            <div className="mt-1 font-display text-lg font-extrabold text-white">
              {round.songTitle}
            </div>
            {round.artistName && (
              <div className="text-xs text-emerald-200/85">Artist: {round.artistName}</div>
            )}
          </div>
        </div>
      </motion.div>

      {/* Original Recording Replay Section */}
      <motion.div
        initial={animationsOn ? { opacity: 0, y: 14 } : false}
        animate={animationsOn ? { opacity: 1, y: 0 } : false}
        transition={{ delay: 0.15 }}
        className="glass-panel rounded-3xl p-6 sm:p-7 space-y-4 border-emerald-400/25"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg sm:text-xl font-extrabold text-white">
            🎵 LISTEN TO ORIGINAL PERFORMANCE
          </h3>
          <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300 border border-emerald-400/25">
            {round.audioCleanedUp
              ? 'Server Temp Audio Cleaned Up'
              : 'Un-reversed Original Recording'}
          </span>
        </div>

        <AudioPlayer
          srcUrl={round.originalAudioUrl}
          playerId={myPlayerId}
          peaks={cachedWaveform}
          title={`${singer?.name}'s Original Performance`}
          subtitle={`${round.songTitle}${round.artistName ? ` — ${round.artistName}` : ''}`}
          accent="emerald"
          fallbackDuration={round.durationSec}
          preserveOnServerDelete
          onPlaybackEnded={() => onReplayFinished?.(round.roundNumber)}
        />
      </motion.div>

      {/* Next Round Button */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={handleAdvance}
          disabled={advancing}
          className="neon-btn-primary inline-flex w-full sm:w-auto min-w-[260px] items-center justify-center gap-2.5 rounded-2xl px-8 py-4 text-lg font-extrabold text-white cursor-pointer disabled:opacity-50"
        >
          {advancing ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading...
            </>
          ) : isFinalRound ? (
            <>
              <Trophy className="h-5 w-5" />
              VIEW FINAL WINNER
            </>
          ) : (
            <>
              NEXT ROUND
              <ArrowRight className="h-5 w-5" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
