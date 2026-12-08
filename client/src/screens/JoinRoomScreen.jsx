import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, LogIn, KeyRound, Loader2 } from 'lucide-react';

export default function JoinRoomScreen({ onJoin, onBack }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length !== 6) {
      setError('Enter the 6-character room code shared by your friend.');
      return;
    }

    setJoining(true);
    setError('');
    const errMsg = await onJoin(cleaned);
    setJoining(false);
    if (errMsg) {
      setError(errMsg);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-300 hover:text-white cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Home
      </button>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel rounded-3xl p-7 space-y-6"
      >
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-300 border border-blue-400/30">
            <KeyRound className="h-7 w-7" />
          </div>
          <h2 className="font-display text-2xl font-extrabold text-white">Join a Room</h2>
          <p className="text-sm text-slate-300">
            Enter the 6-character code to join your friend&apos;s multiplayer room.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="room-code-input" className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              6-Character Room Code
            </label>
            <input
              id="room-code-input"
              type="text"
              maxLength={6}
              autoFocus
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                if (error) setError('');
              }}
              placeholder="e.g. A7K9M2"
              className="w-full rounded-xl border border-white/15 bg-slate-950/80 py-4 text-center font-mono text-2xl font-black tracking-[0.35em] text-white placeholder:tracking-normal placeholder:text-base placeholder:font-normal placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            {error && <p className="text-xs font-medium text-rose-400 text-center">{error}</p>}
          </div>

          <button
            type="submit"
            disabled={joining || code.length !== 6}
            className="neon-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-base font-bold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {joining ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Joining Room...
              </>
            ) : (
              <>
                <LogIn className="h-5 w-5" />
                Join Room
              </>
            )}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
