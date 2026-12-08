import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Copy,
  Check,
  Users,
  Play,
  Loader2,
  Crown,
  Wifi,
  WifiOff,
  SlidersHorizontal,
  ArrowLeft,
} from 'lucide-react';

export default function LobbyScreen({
  room,
  myPlayerId,
  onStartGame,
  onUpdateSettings,
  onLeaveRoom,
}) {
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);

  const me = room.players.find((p) => p.playerId === myPlayerId);
  const isHost = Boolean(me?.isHost);
  const player1 = room.players.find((p) => p.slot === 1) || room.players[0];
  const player2 = room.players.find((p) => p.slot === 2) || null;
  const bothConnected = room.players.length === 2 && room.players.every((p) => p.connected);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback select
    }
  };

  const handleStart = async () => {
    setStarting(true);
    await onStartGame();
    setStarting(false);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <button
        type="button"
        onClick={onLeaveRoom}
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300 hover:text-white cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Leave Room
      </button>

      {/* Room Code Banner */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel rounded-3xl p-6 sm:p-8 text-center space-y-4"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/30 bg-purple-500/15 px-3.5 py-1 text-xs font-bold text-purple-200">
          <Users className="h-3.5 w-3.5 text-pink-400" />
          Multiplayer Waiting Lobby (Max 2 Players)
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
            Share Room Code
          </p>
          <div className="mt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <div className="rounded-2xl border border-purple-400/35 bg-slate-950/85 px-6 py-3 font-mono text-3xl sm:text-4xl font-black tracking-[0.28em] text-white shadow-inner">
              {room.code}
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-800/80 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-700 transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-purple-300" />
                  Copy Code
                </>
              )}
            </button>
          </div>
        </div>

        {/* Players Roster */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-left">
          <div className="rounded-2xl border border-purple-400/35 bg-purple-500/10 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-purple-300">
                Player 1
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300">
                <Crown className="h-3.5 w-3.5" />
                Host
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <div className="truncate font-display text-lg font-bold text-white">
                {player1?.name}
                {player1?.playerId === myPlayerId ? ' (You)' : ''}
              </div>
              {player1?.connected ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                  <Wifi className="h-3 w-3" />
                  Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                  <WifiOff className="h-3 w-3" />
                  Reconnecting
                </span>
              )}
            </div>
          </div>

          <div
            className={`rounded-2xl border p-4 ${
              player2
                ? 'border-blue-400/35 bg-blue-500/10'
                : 'border-dashed border-white/15 bg-slate-900/45'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-300">
                Player 2
              </span>
              {!player2 && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
              )}
            </div>
            {player2 ? (
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <div className="truncate font-display text-lg font-bold text-white">
                  {player2.name}
                  {player2.playerId === myPlayerId ? ' (You)' : ''}
                </div>
                {player2.connected ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <Wifi className="h-3 w-3" />
                    Connected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                    <WifiOff className="h-3 w-3" />
                    Reconnecting
                  </span>
                )}
              </div>
            ) : (
              <div className="mt-2 text-sm text-slate-400">
                Waiting for another player to join...
              </div>
            )}
          </div>
        </div>

        {/* Match Settings (Host adjustable in Lobby) */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-left space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <SlidersHorizontal className="h-3.5 w-3.5 text-pink-400" />
            Match Options
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Number of Rounds</div>
              <div className="text-xs text-slate-400">Default is 10 rounds (equal turns)</div>
            </div>
            <div className="flex items-center gap-1.5">
              {[2, 4, 6, 8, 10].map((num) => (
                <button
                  key={num}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onUpdateSettings({ maxRounds: num })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    room.maxRounds === num
                      ? 'bg-purple-600 text-white shadow shadow-purple-500/40'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  } ${isHost ? 'cursor-pointer' : 'opacity-70 cursor-default'}`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1 border-t border-white/5">
            <div>
              <div className="text-sm font-semibold text-white">Starting Singer</div>
              <div className="text-xs text-slate-400">
                {room.randomizeFirstSinger
                  ? 'Randomly pick who sings Round 1'
                  : 'Player 1 sings Round 1, Player 2 guesses'}
              </div>
            </div>
            <button
              type="button"
              disabled={!isHost}
              onClick={() =>
                onUpdateSettings({ randomizeFirstSinger: !room.randomizeFirstSinger })
              }
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                room.randomizeFirstSinger
                  ? 'border-pink-400/40 bg-pink-500/20 text-pink-200'
                  : 'border-white/15 bg-slate-800 text-slate-300'
              } ${isHost ? 'cursor-pointer' : 'opacity-70 cursor-default'}`}
            >
              {room.randomizeFirstSinger ? 'Random' : 'Player 1 First'}
            </button>
          </div>
        </div>

        {/* Start Game Button or Wait Banner */}
        {!player2 ? (
          <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-sm font-medium text-amber-200">
            Waiting for Player 2 to enter code <span className="font-mono font-bold">{room.code}</span>...
          </div>
        ) : isHost ? (
          <button
            type="button"
            onClick={handleStart}
            disabled={!bothConnected || starting}
            className="neon-btn-primary flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-lg font-extrabold text-white cursor-pointer disabled:opacity-50"
          >
            {starting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Starting Match...
              </>
            ) : (
              <>
                <Play className="h-5 w-5 fill-current" />
                Start Game
              </>
            )}
          </button>
        ) : (
          <div className="rounded-2xl border border-blue-400/25 bg-blue-500/10 p-4 text-sm font-semibold text-blue-200">
            Both players connected! Waiting for {player1?.name} to start the game...
          </div>
        )}
      </motion.div>
    </div>
  );
}
