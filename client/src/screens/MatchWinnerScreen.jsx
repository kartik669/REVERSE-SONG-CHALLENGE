import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Trophy, RotateCcw, Home, Sparkles, Loader2, Medal } from 'lucide-react';
import ConfettiOverlay from '../components/ConfettiOverlay.jsx';
import { playMatchWinFanfare } from '../utils/soundEffects.js';

export default function MatchWinnerScreen({
  room,
  myPlayerId,
  onPlayAgain,
  onReturnHome,
}) {
  const [restarting, setRestarting] = useState(false);

  const matchResult = room.matchResult || {};
  const isTie = Boolean(matchResult.isTie);
  const sortedPlayers = [...room.players].sort((a, b) => b.totalPoints - a.totalPoints);

  useEffect(() => {
    playMatchWinFanfare();
  }, []);

  const handlePlayAgain = async () => {
    setRestarting(true);
    await onPlayAgain();
    setRestarting(false);
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      <ConfettiOverlay active durationMs={6500} />

      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="glass-panel rounded-3xl p-7 sm:p-10 text-center space-y-6 border-amber-400/35"
      >
        <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
          <motion.div
            animate={{ rotate: [0, 10, -10, 0], scale: [1, 1.06, 1] }}
            transition={{ duration: 2.5, repeat: Infinity }}
            className="flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-300 via-yellow-500 to-orange-500 text-slate-950 shadow-[0_0_50px_rgba(250,204,21,0.55)]"
          >
            <Trophy className="h-12 w-12" />
          </motion.div>
          <Sparkles className="absolute -right-4 -top-2 h-7 w-7 text-amber-300 animate-pulse" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-amber-200 border border-amber-400/30">
            Match Complete • {room.maxRounds} Rounds
          </div>

          {isTie ? (
            <h2 className="font-display text-4xl sm:text-5xl font-black text-amber-300 neon-text-gold">
              IT&apos;S A TIE!
            </h2>
          ) : (
            <motion.h2
              initial={{ scale: 0.9 }}
              animate={{ scale: 1 }}
              className="font-display text-3xl sm:text-5xl font-black bg-gradient-to-r from-amber-200 via-yellow-300 to-orange-300 bg-clip-text text-transparent neon-text-gold"
            >
              {matchResult.winnerName} WINS!
            </motion.h2>
          )}
          <p className="text-sm text-slate-300">
            Final Match Scoreboard
          </p>
        </div>

        {/* Final Scoreboard */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
          {sortedPlayers.map((p, idx) => {
            const isWinner = !isTie && p.playerId === matchResult.winnerId;
            const isMe = p.playerId === myPlayerId;

            return (
              <div
                key={p.playerId}
                className={`rounded-2xl border p-5 space-y-3 ${
                  isWinner
                    ? 'border-amber-400/50 bg-amber-500/10 shadow-lg shadow-amber-500/10'
                    : 'border-white/10 bg-slate-900/65'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold ${
                        idx === 0
                          ? 'bg-amber-400/25 text-amber-200'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      <Medal className="h-3.5 w-3.5" />#{idx + 1}
                    </span>
                    <span className="font-display text-lg font-bold text-white">
                      {p.name}
                      {isMe ? ' (You)' : ''}
                    </span>
                  </div>
                  <div className="font-display text-3xl font-black text-amber-300">
                    {p.totalPoints}
                    <span className="ml-1 text-xs font-semibold text-slate-400">pts</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-slate-950/65 p-2">
                    <div className="font-bold text-emerald-300 text-base">{p.correctGuesses}</div>
                    <div className="text-slate-400">Correct</div>
                  </div>
                  <div className="rounded-xl bg-slate-950/65 p-2">
                    <div className="font-bold text-rose-300 text-base">{p.wrongGuesses}</div>
                    <div className="text-slate-400">Wrong</div>
                  </div>
                  <div className="rounded-xl bg-slate-950/65 p-2">
                    <div className="font-bold text-purple-300 text-base">{p.hintsUsed}</div>
                    <div className="text-slate-400">Hints Used</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={handlePlayAgain}
            disabled={restarting || room.players.length < 2}
            className="neon-btn-primary inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl px-7 py-4 text-base font-extrabold text-white cursor-pointer disabled:opacity-50"
          >
            {restarting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Starting New Match...
              </>
            ) : (
              <>
                <RotateCcw className="h-5 w-5" />
                Play Again
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onReturnHome}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-white/15 bg-slate-800/80 px-7 py-4 text-base font-bold text-slate-100 hover:bg-slate-700 transition cursor-pointer"
          >
            <Home className="h-5 w-5" />
            Return to Home
          </button>
        </div>
      </motion.div>
    </div>
  );
}
