import { Mic, Headphones, Sparkles } from 'lucide-react';

export default function ScoreBoard({ room, myPlayerId }) {
  if (!room || !room.players) return null;
  const round = room.round;

  return (
    <div className="glass-panel rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-purple-500/15 px-3 py-1 text-xs font-bold text-purple-200 border border-purple-400/25">
          <Sparkles className="h-3.5 w-3.5 text-pink-400" />
          Round {room.currentRound} of {room.maxRounds}
        </div>

        {round && (
          <div className="text-xs font-medium text-slate-300">
            {round.singerId === myPlayerId ? (
              <span className="text-pink-300 font-semibold">Your Turn to Sing</span>
            ) : (
              <span className="text-blue-300 font-semibold">Your Turn to Guess</span>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {room.players.map((p) => {
          const isMe = p.playerId === myPlayerId;
          const isSinger = round?.singerId === p.playerId;
          const isGuesser = round?.guesserId === p.playerId;

          return (
            <div
              key={p.playerId}
              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition ${
                isMe
                  ? 'border-purple-400/40 bg-purple-500/10'
                  : 'border-white/10 bg-slate-900/60'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isSinger
                      ? 'bg-pink-500/20 text-pink-300 border border-pink-400/30'
                      : 'bg-blue-500/20 text-blue-300 border border-blue-400/30'
                  }`}
                >
                  {isSinger ? <Mic className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-sm text-white">
                      {p.name}
                    </span>
                    {isMe && (
                      <span className="rounded bg-white/10 px-1.5 py-0.2 text-[10px] font-bold text-slate-200">
                        YOU
                      </span>
                    )}
                    <span
                      className={`h-2 w-2 rounded-full ${
                        p.connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                      }`}
                      title={p.connected ? 'Connected' : 'Disconnected'}
                    />
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {isSinger ? 'Singing' : isGuesser ? 'Guessing' : `Player ${p.slot}`} •{' '}
                    {p.correctGuesses}✓ {p.wrongGuesses}✗ • {p.hintsUsed} hints
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0 pl-2">
                <div className="font-display text-xl font-extrabold text-amber-300">
                  {p.totalPoints}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">pts</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
