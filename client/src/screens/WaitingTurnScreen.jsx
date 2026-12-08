import { motion } from 'framer-motion';
import { Mic, Headphones, Waves, Sparkles } from 'lucide-react';

export default function WaitingTurnScreen({ room, myPlayerId }) {
  const round = room.round;
  const singer = room.players.find((p) => p.playerId === round?.singerId);
  const guesser = room.players.find((p) => p.playerId === round?.guesserId);
  const amISinger = round?.singerId === myPlayerId;

  const singerStatusText = {
    ready: `${singer?.name} is getting ready to sing...`,
    recording: `${singer?.name} is singing into their microphone right now!`,
    entering_song: `${singer?.name} finished singing and is entering the song title...`,
    processing: `Reversing ${singer?.name}'s audio samples...`,
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-3xl p-8 sm:p-10 text-center space-y-6"
    >
      <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
        <span className="animate-pulse-ring absolute inset-0 rounded-full bg-purple-500/30" />
        <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 via-pink-500 to-blue-500 shadow-xl shadow-purple-500/30">
          {amISinger ? (
            <Headphones className="h-9 w-9 text-white" />
          ) : (
            <Mic className="h-9 w-9 text-white" />
          )}
        </div>
      </div>

      {!amISinger ? (
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 px-3 py-1 text-xs font-bold text-blue-200 border border-blue-400/25">
            <Waves className="h-3.5 w-3.5 text-blue-300" />
            Get Ready to Guess!
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            {singerStatusText[round?.singerStatus] || `${singer?.name} is recording...`}
          </h2>
          <p className="text-sm text-slate-300 max-w-md mx-auto">
            As soon as {singer?.name} submits, you&apos;ll receive the reversed singing audio to decode!
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-pink-500/15 px-3 py-1 text-xs font-bold text-pink-200 border border-pink-400/25">
            <Sparkles className="h-3.5 w-3.5 text-pink-300" />
            Reversed Audio Sent!
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            {guesser?.name} is listening &amp; guessing!
          </h2>
          <p className="text-sm text-slate-300 max-w-md mx-auto">
            Your song title &ldquo;{round?.songTitle}&rdquo; is safely hidden until {guesser?.name} submits their guess.
          </p>
        </div>
      )}

      {/* Animated equalizer bars */}
      <div className="mx-auto flex h-10 max-w-xs items-end justify-center gap-1.5 pt-2">
        {[0.35, 0.7, 0.95, 0.5, 0.85, 0.6, 0.9, 0.45, 0.75, 0.4].map((h, i) => (
          <motion.div
            key={i}
            animate={{ scaleY: [0.35, h, 0.35] }}
            transition={{
              duration: 1.1,
              repeat: Infinity,
              delay: i * 0.08,
              ease: 'easeInOut',
            }}
            style={{ originY: 1 }}
            className="h-full w-2 rounded-full bg-gradient-to-t from-purple-500 via-pink-500 to-blue-400"
          />
        ))}
      </div>
    </motion.div>
  );
}
