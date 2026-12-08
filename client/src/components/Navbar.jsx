import { Music2, Trophy, HelpCircle, Settings, Wifi, WifiOff, LogOut, MessageCircle } from 'lucide-react';

export default function Navbar({
  playerName,
  totalPoints,
  connected,
  inRoom,
  roomCode,
  canChat = false,
  isChatOpen = false,
  unreadChatCount = 0,
  onToggleChat,
  onNavigate,
  onLeaveRoom,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070714]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => (inRoom ? null : onNavigate('home'))}
          className={`flex items-center gap-2.5 text-left ${inRoom ? 'cursor-default' : 'cursor-pointer group'}`}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 via-pink-500 to-blue-500 shadow-lg shadow-purple-500/30 transition group-hover:scale-105">
            <Music2 className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="font-display text-sm sm:text-base font-bold tracking-wide text-white leading-tight">
              REVERSE SONG CHALLENGE
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                {connected ? (
                  <>
                    <Wifi className="h-3 w-3 text-emerald-400" />
                    <span className="text-emerald-300">Live</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3 w-3 text-amber-400" />
                    <span className="text-amber-300">Reconnecting...</span>
                  </>
                )}
              </span>
              {roomCode && (
                <span className="rounded bg-purple-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-purple-200 border border-purple-400/25">
                  ROOM {roomCode}
                </span>
              )}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {playerName && (
            <div className="hidden sm:flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-1.5 text-xs">
              <span className="font-semibold text-white">{playerName}</span>
              <span className="text-slate-500">•</span>
              <span className="font-bold text-amber-300">{totalPoints} pts</span>
            </div>
          )}

          {!inRoom && playerName && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('leaderboard')}
                title="Leaderboard"
                className="rounded-xl border border-white/10 bg-slate-900/70 p-2 text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer"
              >
                <Trophy className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('how_to_play')}
                title="How to Play"
                className="rounded-xl border border-white/10 bg-slate-900/70 p-2 text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                title="Settings"
                className="rounded-xl border border-white/10 bg-slate-900/70 p-2 text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer"
              >
                <Settings className="h-4 w-4" />
              </button>
            </>
          )}

          {canChat && (
            <button
              type="button"
              onClick={onToggleChat}
              aria-label="Toggle Room Chat"
              className={`relative inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                isChatOpen
                  ? 'border-purple-400/60 bg-purple-600/30 text-white'
                  : 'border-purple-400/30 bg-purple-500/15 text-purple-100 hover:bg-purple-500/25'
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5 text-pink-300" />
              <span>Chat</span>
              {unreadChatCount > 0 && (
                <span className="inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-pink-500 px-1 text-[10px] font-extrabold text-white shadow shadow-pink-500/50">
                  {unreadChatCount > 99 ? '99+' : unreadChatCount}
                </span>
              )}
            </button>
          )}

          {inRoom && (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
