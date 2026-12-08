import { useState } from 'react';
import { motion } from 'framer-motion';
import { Mic, Music2, ArrowRight, Sparkles } from 'lucide-react';

export default function LoginScreen({ initialName = '', onContinue }) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!clean) {
      setError('Please enter your player name to continue.');
      return;
    }
    if (clean.length > 24) {
      setError('Name must be 24 characters or fewer.');
      return;
    }
    onContinue(clean);
  };

  return (
    <div className="flex min-h-[calc(100vh-76px)] items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4 }}
        className="glass-panel w-full max-w-md rounded-3xl p-7 sm:p-9 space-y-6"
      >
        <div className="text-center space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 via-pink-500 to-blue-500 shadow-xl shadow-purple-500/35">
            <Mic className="h-8 w-8 text-white" />
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-purple-500/15 px-3 py-1 text-xs font-semibold text-purple-200 border border-purple-400/25">
            <Sparkles className="h-3.5 w-3.5 text-pink-400" />
            2-Player Multiplayer Music Party
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight bg-gradient-to-r from-purple-300 via-pink-300 to-blue-300 bg-clip-text text-transparent">
            REVERSE SONG CHALLENGE
          </h1>
          <p className="text-sm text-slate-300">
            Sing a song, flip it backward, and challenge your friend to guess the real title!
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="player-name-input" className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Your Player Name
            </label>
            <div className="relative">
              <Music2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-400" />
              <input
                id="player-name-input"
                type="text"
                maxLength={24}
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter your name (e.g., Alex)"
                className="w-full rounded-xl border border-white/15 bg-slate-950/75 py-3.5 pl-10 pr-4 text-white placeholder-slate-500 focus:border-pink-500 focus:outline-none focus:ring-2 focus:ring-pink-500/30"
              />
            </div>
            {error && <p className="text-xs font-medium text-rose-400">{error}</p>}
          </div>

          <button
            type="submit"
            className="neon-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-base font-bold text-white cursor-pointer"
          >
            Continue
            <ArrowRight className="h-5 w-5" />
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          No email, password, or registration required. Saved locally for quick play.
        </p>
      </motion.div>
    </div>
  );
}
