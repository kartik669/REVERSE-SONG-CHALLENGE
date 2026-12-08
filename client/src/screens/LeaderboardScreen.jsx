import { useEffect, useState } from 'react';
import { ArrowLeft, Trophy, RefreshCw, Medal } from 'lucide-react';
import { apiUrl } from '../utils/config.js';

export default function LeaderboardScreen({ roomCode = '', onBack }) {
  const [tab, setTab] = useState(roomCode ? 'room' : 'session');
  const [sessionRows, setSessionRows] = useState([]);
  const [roomRows, setRoomRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchBoard = async () => {
    setLoading(true);
    try {
      const qs = roomCode ? `?roomCode=${encodeURIComponent(roomCode)}` : '';
      const res = await fetch(apiUrl(`/api/leaderboard${qs}`));
      if (res.ok) {
        const data = await res.json();
        setSessionRows(data.sessionLeaderboard || []);
        setRoomRows(data.roomLeaderboard || []);
      }
    } catch {
      // Ignore network hiccup
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBoard();
  }, [roomCode]);

  const rows = tab === 'room' && roomCode ? roomRows : sessionRows;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <button
          type="button"
          onClick={fetchBoard}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/70 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-400/30">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-extrabold text-white">Leaderboard</h2>
              <p className="text-sm text-slate-400">
                Multiplayer rankings from active & completed matches
              </p>
            </div>
          </div>

          {roomCode && (
            <div className="inline-flex rounded-xl border border-white/10 bg-slate-950/70 p-1">
              <button
                type="button"
                onClick={() => setTab('room')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  tab === 'room' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Current Room ({roomCode})
              </button>
              <button
                type="button"
                onClick={() => setTab('session')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  tab === 'session' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                All Session Players
              </button>
            </div>
          )}
        </div>

        {rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-slate-900/40 p-10 text-center text-sm text-slate-400">
            No multiplayer scores recorded in this session yet. Create or join a room to play!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-3">Rank</th>
                  <th className="py-3 px-3">Player</th>
                  <th className="py-3 px-3 text-right">Points</th>
                  <th className="py-3 px-3 text-right">Correct</th>
                  <th className="py-3 px-3 text-right">Wrong</th>
                  <th className="py-3 px-3 text-right">Hints</th>
                  <th className="py-3 px-3 text-right">Matches</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {rows.map((row) => (
                  <tr key={row.playerId} className="hover:bg-white/[0.03] transition">
                    <td className="py-3.5 px-3 font-bold">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs ${
                          row.rank === 1
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                            : row.rank === 2
                            ? 'bg-slate-300/15 text-slate-200 border border-slate-400/25'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {row.rank === 1 && <Medal className="h-3.5 w-3.5" />}#{row.rank}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-white">{row.playerName}</td>
                    <td className="py-3.5 px-3 text-right font-display font-extrabold text-amber-300">
                      {row.totalPoints}
                    </td>
                    <td className="py-3.5 px-3 text-right font-semibold text-emerald-300">
                      {row.correctGuesses}
                    </td>
                    <td className="py-3.5 px-3 text-right text-rose-300">{row.wrongGuesses}</td>
                    <td className="py-3.5 px-3 text-right text-purple-300">{row.hintsUsed}</td>
                    <td className="py-3.5 px-3 text-right text-slate-300">{row.matchesPlayed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
