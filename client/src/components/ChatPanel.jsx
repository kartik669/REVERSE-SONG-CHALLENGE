import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, Send, X, AlertCircle } from 'lucide-react';

function formatMessageTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function ChatPanel({
  isOpen,
  onClose,
  messages = [],
  myPlayerId,
  opponentName = '',
  opponentConnected = false,
  typingSenderName = '',
  onSendMessage,
  onTypingChange,
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const listEndRef = useRef(null);
  const inputRef = useRef(null);
  const stopTypingTimerRef = useRef(null);
  const lastTypingEmitRef = useRef(0);

  // Auto-scroll to latest message when panel opens or messages arrive
  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages, typingSenderName]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  // Clean up typing timer on unmount or close
  useEffect(() => {
    if (!isOpen) {
      if (stopTypingTimerRef.current) {
        clearTimeout(stopTypingTimerRef.current);
        stopTypingTimerRef.current = null;
      }
      onTypingChange?.(false);
    }
    return () => {
      if (stopTypingTimerRef.current) {
        clearTimeout(stopTypingTimerRef.current);
        stopTypingTimerRef.current = null;
      }
    };
  }, [isOpen, onTypingChange]);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setText(val);
    if (error) setError('');

    const now = Date.now();
    if (val.trim()) {
      if (now - lastTypingEmitRef.current > 1000) {
        lastTypingEmitRef.current = now;
        onTypingChange?.(true);
      }
      if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
      stopTypingTimerRef.current = setTimeout(() => {
        lastTypingEmitRef.current = 0;
        onTypingChange?.(false);
      }, 1800);
    } else {
      if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
      lastTypingEmitRef.current = 0;
      onTypingChange?.(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    if (trimmed.length > 500) {
      setError('Message must be 500 characters or fewer.');
      return;
    }

    setSending(true);
    setError('');
    if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
    lastTypingEmitRef.current = 0;
    onTypingChange?.(false);

    const errMsg = await onSendMessage(trimmed);
    setSending(false);
    if (errMsg) {
      setError(errMsg);
    } else {
      setText('');
      inputRef.current?.focus();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.96 }}
          transition={{ duration: 0.18 }}
          aria-label="Room Chat Panel"
          className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96 z-40 glass-panel flex flex-col overflow-hidden rounded-3xl border border-purple-400/35 shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/70 px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 to-pink-500 text-white">
                <MessageCircle className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-white leading-tight">
                  Room Chat
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      opponentName && opponentConnected
                        ? 'bg-emerald-400'
                        : 'bg-slate-500'
                    }`}
                  />
                  {opponentName
                    ? opponentConnected
                      ? `Chatting with ${opponentName}`
                      : `${opponentName} offline`
                    : 'Waiting for Player 2'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Chat"
              className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="h-72 sm:h-80 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-slate-950/35">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center px-4">
                <MessageCircle className="h-8 w-8 text-purple-400/50 mb-2" />
                <p className="text-xs text-slate-400 leading-relaxed">
                  No messages yet. Say hello! Messages stay private to this room and clear when the match ends.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMine = msg.senderId === myPlayerId;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div className="mb-0.5 flex items-center gap-1.5 px-1 text-[10px]">
                      <span
                        className={`font-bold ${
                          isMine ? 'text-pink-300' : 'text-blue-300'
                        }`}
                      >
                        {isMine ? `${msg.senderName} (You)` : msg.senderName}
                      </span>
                      <span className="text-slate-500">
                        {formatMessageTime(msg.timestamp)}
                      </span>
                    </div>

                    <div
                      className={`max-w-[82%] break-words rounded-2xl px-3.5 py-2 text-sm leading-snug ${
                        isMine
                          ? 'rounded-br-sm bg-gradient-to-br from-purple-600/90 to-pink-600/90 text-white shadow-md shadow-purple-500/20'
                          : 'rounded-bl-sm border border-blue-400/25 bg-slate-800/95 text-slate-100'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={listEndRef} />
          </div>

          {/* Typing indicator */}
          {typingSenderName && (
            <div className="flex items-center gap-2 border-t border-white/5 bg-slate-950/55 px-4 py-1.5 text-xs text-blue-300">
              <span className="inline-flex items-center gap-0.5">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-bounce" />
                <span
                  className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-bounce"
                  style={{ animationDelay: '120ms' }}
                />
                <span
                  className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-bounce"
                  style={{ animationDelay: '240ms' }}
                />
              </span>
              <span>{typingSenderName} is typing...</span>
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div className="flex items-center gap-1.5 border-t border-rose-500/30 bg-rose-950/80 px-3.5 py-2 text-xs text-rose-200">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-white/10 bg-slate-950/75 p-3 space-y-1.5"
          >
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                maxLength={500}
                value={text}
                onChange={handleInputChange}
                placeholder="Type a message..."
                aria-label="Chat message input"
                className="flex-1 rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/25"
              />
              <button
                type="submit"
                disabled={!text.trim() || sending}
                aria-label="Send message"
                className="neon-btn-primary inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
            {text.length >= 400 && (
              <div className="text-right text-[10px] text-slate-400">
                {text.length} / 500
              </div>
            )}
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
