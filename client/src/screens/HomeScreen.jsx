import { motion } from 'framer-motion';
import {
  Music2,
  PlusCircle,
  LogIn,
  HelpCircle,
  Trophy,
  Settings,
  Star,
  Mic,
  Waves,
} from 'lucide-react';

export default function HomeScreen({
  playerName,
  totalPoints,
  onCreateRoom,
  onJoinRoom,
  onHowToPlay,
  onLeaderboard,
  onSettings,
  creatingRoom = false,
}) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-12 space-y-8">
      {/* Hero Banner */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel relative overflow-hidden rounded-3xl p-6 sm:p-10"
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-pink-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-12 -bottom-12 h-52 w-52 rounded-full bg-blue-500/15 blur-3xl" />

        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/30 bg-purple-500/15 px-3.5 py-1 text-xs font-bold text-purple-200">
              <Waves className="h-3.5 w-3.5 text-pink-400" />
              Real Audio Reversal Party Game
            </div>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 via-pink-500 to-blue-500 shadow-lg shadow-purple-500/30">
                <Music2 className="h-6 w-6 text-white" />
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-white via-purple-200 to-pink-200 bg-clip-text text-transparent">
                REVERSE SONG CHALLENGE
              </h1>
            </div>
            <p className="text-base sm:text-lg text-slate-300">
              Welcome, <span className="font-bold text-white">{playerName}</span>! Ready to sing backward and guess hits?
            </p>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-5 py-4 shrink-0 self-start sm:self-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              <Star className="h-6 w-6 fill-current" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
                Total Points
              </div>
              <div className="font-display text-2xl font-black text-amber-300">
                {totalPoints}
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Primary Room Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <motion.button
          whileHover={{ scale: 1.015 }}
          whileTap={{ scale: 0.985 }}
          type="button"
          onClick={onCreateRoom}
          disabled={creatingRoom}
          className="neon-btn-primary group relative flex items-center justify-between rounded-2xl p-6 text-left cursor-pointer disabled:opacity-60"
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-100/85">
              <Mic className="h-3.5 w-3.5" />
              Host a Match
            </div>
            <div className="font-display text-2xl font-extrabold text-white">
              {creatingRoom ? 'Creating Room...' : 'Create Room'}
            </div>
            <p className="text-sm text-white/80">
              Generate a 6-character code and invite a friend
            </p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white transition group-hover:rotate-6">
            <PlusCircle className="h-7 w-7" />
          </div>
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.015 }}
          whileTap={{ scale: 0.985 }}
          type="button"
          onClick={onJoinRoom}
          className="glass-panel group flex items-center justify-between rounded-2xl border-blue-400/30 p-6 text-left transition hover:border-blue-400/60 cursor-pointer"
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-300">
              <LogIn className="h-3.5 w-3.5" />
              Enter Room Code
            </div>
            <div className="font-display text-2xl font-extrabold text-white">
              Join Room
            </div>
            <p className="text-sm text-slate-300">
              Join an existing 2-player music duel
            </p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-300 border border-blue-400/30 transition group-hover:translate-x-0.5">
            <LogIn className="h-6 w-6" />
          </div>
        </motion.button>
      </div>

      {/* Secondary Navigation */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={onHowToPlay}
          className="glass-panel flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:border-purple-400/45 hover:bg-slate-900/80 cursor-pointer"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-500/20 text-purple-300 border border-purple-400/25">
            <HelpCircle className="h-5 w-5" />
          </div>
          <div>
            <div className="font-bold text-white">How to Play</div>
            <div className="text-xs text-slate-400">Rules & scoring guide</div>
          </div>
        </button>

        <button
          type="button"
          onClick={onLeaderboard}
          className="glass-panel flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:border-amber-400/45 hover:bg-slate-900/80 cursor-pointer"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/25">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <div className="font-bold text-white">Leaderboard</div>
            <div className="text-xs text-slate-400">Top session scores</div>
          </div>
        </button>

        <button
          type="button"
          onClick={onSettings}
          className="glass-panel flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:border-pink-400/45 hover:bg-slate-900/80 cursor-pointer"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pink-500/20 text-pink-300 border border-pink-400/25">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <div className="font-bold text-white">Settings</div>
            <div className="text-xs text-slate-400">Name, mic & audio SFX</div>
          </div>
        </button>
      </div>
    </div>
  );
}
