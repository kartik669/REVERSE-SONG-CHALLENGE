import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import Navbar from './components/Navbar.jsx';
import ScoreBoard from './components/ScoreBoard.jsx';
import ToastContainer from './components/ToastContainer.jsx';
import ChatPanel from './components/ChatPanel.jsx';
import LoginScreen from './screens/LoginScreen.jsx';
import HomeScreen from './screens/HomeScreen.jsx';
import JoinRoomScreen from './screens/JoinRoomScreen.jsx';
import LobbyScreen from './screens/LobbyScreen.jsx';
import SingingScreen from './screens/SingingScreen.jsx';
import WaitingTurnScreen from './screens/WaitingTurnScreen.jsx';
import GuessingScreen from './screens/GuessingScreen.jsx';
import ResultScreen from './screens/ResultScreen.jsx';
import MatchWinnerScreen from './screens/MatchWinnerScreen.jsx';
import LeaderboardScreen from './screens/LeaderboardScreen.jsx';
import HowToPlayScreen from './screens/HowToPlayScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';
import { emitWithAck, getSocket } from './utils/socket.js';
import { SERVER_URL } from './utils/config.js';
import {
  getActiveRoomCode,
  getCareerStats,
  getPlayerName,
  getTabPlayerId,
  resetCareerStats,
  setActiveRoomCode,
  setPlayerName as persistPlayerName,
  updateCareerStats,
} from './utils/storage.js';

export default function App() {
  const [playerId] = useState(() => getTabPlayerId());
  const [playerName, setPlayerNameState] = useState(() => getPlayerName());
  const [careerStats, setCareerStats] = useState(() => getCareerStats());
  const [view, setView] = useState('home'); // 'home' | 'join_room' | 'leaderboard' | 'how_to_play' | 'settings'
  const [room, setRoom] = useState(null);
  const [connected, setConnected] = useState(false);
  const [missingServerUrlHint, setMissingServerUrlHint] = useState(false);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [typingSenderName, setTypingSenderName] = useState('');

  const syncedRoundsRef = useRef(new Set());
  const syncedMatchesRef = useRef(new Set());
  const isChatOpenRef = useRef(false);
  const typingClearTimerRef = useRef(null);
  isChatOpenRef.current = isChatOpen;

  const addToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Sync round & match results into persistent local career stats exactly once per event
  useEffect(() => {
    if (!room) return;

    if (room.round && room.round.phase === 'result') {
      const roundKey = `${room.code}:R${room.round.roundNumber}`;
      if (!syncedRoundsRef.current.has(roundKey)) {
        syncedRoundsRef.current.add(roundKey);
        const me = room.players.find((p) => p.playerId === playerId);
        if (me) {
          const isGuesser = room.round.guesserId === playerId;
          const isCorrect = Boolean(room.round.isCorrect);
          const delta = Number(me.currentRoundPoints || 0);
          const hintsThisRound = isGuesser ? Number(room.round.hintsUsed || 0) : 0;

          const updated = updateCareerStats((prev) => ({
            ...prev,
            totalPoints: Math.max(0, prev.totalPoints + delta),
            correctGuesses: prev.correctGuesses + (isGuesser && isCorrect ? 1 : 0),
            wrongGuesses: prev.wrongGuesses + (isGuesser && !isCorrect ? 1 : 0),
            hintsUsed: prev.hintsUsed + hintsThisRound,
          }));
          setCareerStats(updated);
        }
      }
    }

    if (room.status === 'finished') {
      const matchKey = `${room.code}:F${room.matchHistory?.length || 0}`;
      if (!syncedMatchesRef.current.has(matchKey)) {
        syncedMatchesRef.current.add(matchKey);
        const updated = updateCareerStats((prev) => ({
          ...prev,
          matchesPlayed: prev.matchesPlayed + 1,
        }));
        setCareerStats(updated);
      }
    }
  }, [room, playerId]);

  useEffect(() => {
    const socket = getSocket();

    const handleConnect = async () => {
      setConnected(true);
      setMissingServerUrlHint(false);
      const savedCode = getActiveRoomCode();
      const savedName = getPlayerName();
      if (savedCode && savedName) {
        const res = await emitWithAck('room:reconnect', {
          roomCode: savedCode,
          playerId,
          playerName: savedName,
        });
        if (res.ok && res.room) {
          setRoom(res.room);
          setChatMessages(res.room.chatMessages || []);
        } else {
          setActiveRoomCode('');
        }
      }
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const handleConnectError = () => {
      const isLocal =
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1';
      if (!isLocal && !SERVER_URL) {
        setMissingServerUrlHint(true);
      }
    };

    const handleRoomState = (nextRoom) => {
      setRoom(nextRoom);
      if (nextRoom?.code) {
        setActiveRoomCode(nextRoom.code);
      }
      if (nextRoom?.status === 'finished' || nextRoom?.status === 'closed') {
        setChatMessages([]);
        setUnreadChatCount(0);
        setTypingSenderName('');
        setIsChatOpen(false);
      }
    };

    const handlePlayerLeft = ({ playerName: leftName }) => {
      addToast(`${leftName || 'The other player'} left the room.`, 'error');
    };

    const handleChatMessage = (msg) => {
      if (!msg) return;
      setChatMessages((prev) => {
        if (prev.some((existing) => existing.id === msg.id)) return prev;
        return [...prev.slice(-199), msg];
      });
      if (msg.senderId !== playerId) {
        setTypingSenderName('');
        if (typingClearTimerRef.current) {
          clearTimeout(typingClearTimerRef.current);
          typingClearTimerRef.current = null;
        }
        if (!isChatOpenRef.current) {
          setUnreadChatCount((c) => c + 1);
          const snippet = msg.text.length > 48 ? `${msg.text.slice(0, 48)}...` : msg.text;
          addToast(`${msg.senderName}: ${snippet}`, 'info');
        }
      }
    };

    const handleChatTyping = ({ senderName, isTyping }) => {
      if (typingClearTimerRef.current) {
        clearTimeout(typingClearTimerRef.current);
        typingClearTimerRef.current = null;
      }
      if (isTyping && senderName) {
        setTypingSenderName(senderName);
        typingClearTimerRef.current = setTimeout(() => {
          setTypingSenderName('');
        }, 3000);
      } else {
        setTypingSenderName('');
      }
    };

    const handleChatCleared = () => {
      setChatMessages([]);
      setUnreadChatCount(0);
      setTypingSenderName('');
      setIsChatOpen(false);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('room:state', handleRoomState);
    socket.on('room:player_left', handlePlayerLeft);
    socket.on('chat:message', handleChatMessage);
    socket.on('chat:typing', handleChatTyping);
    socket.on('chat:cleared', handleChatCleared);

    if (socket.connected) {
      handleConnect();
    }

    return () => {
      if (typingClearTimerRef.current) {
        clearTimeout(typingClearTimerRef.current);
      }
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('room:state', handleRoomState);
      socket.off('room:player_left', handlePlayerLeft);
      socket.off('chat:message', handleChatMessage);
      socket.off('chat:typing', handleChatTyping);
      socket.off('chat:cleared', handleChatCleared);
    };
  }, [playerId, addToast]);

  const handleLoginContinue = (name) => {
    persistPlayerName(name);
    setPlayerNameState(name);
    setView('home');
  };

  const handleChangeName = (newName) => {
    persistPlayerName(newName);
    setPlayerNameState(newName);
    addToast(`Player name updated to ${newName}`, 'success');
  };

  const handleSwitchPlayer = () => {
    persistPlayerName('');
    setPlayerNameState('');
    setView('home');
  };

  const handleResetStats = () => {
    const reset = resetCareerStats();
    setCareerStats(reset);
    addToast('Career stats reset to 0.', 'info');
  };

  const handleCreateRoom = async () => {
    if (!connected) {
      addToast('Connecting to multiplayer server... please try again in a moment.', 'error');
      return;
    }
    setCreatingRoom(true);
    const res = await emitWithAck('room:create', {
      playerId,
      playerName,
      maxRounds: 10,
    });
    setCreatingRoom(false);
    if (!res.ok) {
      addToast(res.error || 'Could not create room.', 'error');
      return;
    }
    setRoom(res.room);
    setChatMessages(res.room.chatMessages || []);
    setUnreadChatCount(0);
    setTypingSenderName('');
    setIsChatOpen(false);
    setActiveRoomCode(res.room.code);
    setView('home');
  };

  const handleJoinRoom = async (roomCode) => {
    if (!connected) {
      return 'Not connected to the server yet. Please wait a second and retry.';
    }
    const res = await emitWithAck('room:join', {
      roomCode,
      playerId,
      playerName,
    });
    if (!res.ok) {
      return res.error || 'Could not join room.';
    }
    setRoom(res.room);
    setChatMessages(res.room.chatMessages || []);
    setUnreadChatCount(0);
    setTypingSenderName('');
    setIsChatOpen(false);
    setActiveRoomCode(res.room.code);
    setView('home');
    return '';
  };

  const handleLeaveRoom = async () => {
    if (room?.code) {
      await emitWithAck('room:leave', {
        roomCode: room.code,
        playerId,
      });
    }
    setRoom(null);
    setChatMessages([]);
    setUnreadChatCount(0);
    setTypingSenderName('');
    setIsChatOpen(false);
    setActiveRoomCode('');
    setView('home');
  };

  const handleUpdateSettings = async (partial) => {
    if (!room?.code) return;
    const res = await emitWithAck('room:update_settings', {
      roomCode: room.code,
      playerId,
      ...partial,
    });
    if (!res.ok) {
      addToast(res.error || 'Could not update lobby settings.', 'error');
    }
  };

  const handleStartGame = async () => {
    if (!room?.code) return;
    const res = await emitWithAck('room:start', {
      roomCode: room.code,
      playerId,
    });
    if (!res.ok) {
      addToast(res.error || 'Could not start the match.', 'error');
    }
  };

  const handleSingerStatus = (status) => {
    if (!room?.code) return;
    getSocket().emit('round:singer_status', {
      roomCode: room.code,
      playerId,
      status,
    });
  };

  const handleSubmitSong = async (payload) => {
    const res = await emitWithAck('round:submit_song', payload);
    if (!res.ok) {
      return res.error || 'Failed to submit song.';
    }
    return '';
  };

  const handleUseHint = async (expectedLevel) => {
    if (!room?.code) return 'Not in an active room.';
    const res = await emitWithAck('round:use_hint', {
      roomCode: room.code,
      playerId,
      expectedLevel,
    });
    if (!res.ok) {
      return res.error || 'Could not unlock hint.';
    }
    return '';
  };

  const handleSubmitAnswer = async (answer) => {
    if (!room?.code) return 'Not in an active room.';
    const res = await emitWithAck('round:submit_answer', {
      roomCode: room.code,
      playerId,
      answer,
    });
    if (!res.ok) {
      return res.error || 'Could not submit answer.';
    }
    return '';
  };

  const handleNextRound = async () => {
    if (!room?.code) return;
    const res = await emitWithAck('round:next', {
      roomCode: room.code,
      playerId,
    });
    if (!res.ok) {
      addToast(res.error || 'Could not advance to next round.', 'error');
    }
  };

  const handleReplayFinished = async (roundNumber) => {
    if (!room?.code) return;
    await emitWithAck('round:replay_finished', {
      roomCode: room.code,
      playerId,
      roundNumber,
    });
  };

  const handlePlayAgain = async () => {
    if (!room?.code) return;
    syncedRoundsRef.current.clear();
    syncedMatchesRef.current.clear();
    const res = await emitWithAck('match:play_again', {
      roomCode: room.code,
      playerId,
    });
    if (!res.ok) {
      addToast(res.error || 'Could not restart match.', 'error');
    } else {
      addToast('New match started — scores reset to 0!', 'success');
    }
  };

  const handleToggleChat = () => {
    setIsChatOpen((open) => {
      const next = !open;
      if (next) setUnreadChatCount(0);
      return next;
    });
  };

  const handleSendChatMessage = async (text) => {
    if (!room?.code) return 'Not in an active room.';
    const res = await emitWithAck('chat:send', {
      roomCode: room.code,
      playerId,
      text,
    });
    if (!res.ok) {
      return res.error || 'Could not send message.';
    }
    return '';
  };

  const handleChatTypingChange = useCallback(
    (isTyping) => {
      if (!room?.code) return;
      getSocket().emit('chat:typing', {
        roomCode: room.code,
        playerId,
        isTyping: Boolean(isTyping),
      });
    },
    [room?.code, playerId]
  );

  const meInRoom = room?.players?.find((p) => p.playerId === playerId);
  const opponentInRoom = room?.players?.find((p) => p.playerId !== playerId);
  const canChat = Boolean(
    playerName &&
      room &&
      (room.status === 'lobby' || room.status === 'playing') &&
      view === 'home'
  );
  const displayedPoints = room && meInRoom ? meInRoom.totalPoints : careerStats.totalPoints;

  const renderMainContent = () => {
    if (!playerName) {
      return <LoginScreen onContinue={handleLoginContinue} />;
    }

    if (view === 'how_to_play') {
      return <HowToPlayScreen onBack={() => setView('home')} />;
    }

    if (view === 'leaderboard') {
      return (
        <LeaderboardScreen
          roomCode={room?.code || ''}
          onBack={() => setView('home')}
        />
      );
    }

    if (view === 'settings') {
      return (
        <SettingsScreen
          playerName={playerName}
          onChangeName={handleChangeName}
          onResetStats={handleResetStats}
          onSwitchPlayer={handleSwitchPlayer}
          onBack={() => setView('home')}
        />
      );
    }

    if (room) {
      if (room.status === 'lobby') {
        return (
          <LobbyScreen
            room={room}
            myPlayerId={playerId}
            onStartGame={handleStartGame}
            onUpdateSettings={handleUpdateSettings}
            onLeaveRoom={handleLeaveRoom}
          />
        );
      }

      if (room.status === 'finished') {
        return (
          <MatchWinnerScreen
            room={room}
            myPlayerId={playerId}
            onPlayAgain={handlePlayAgain}
            onReturnHome={handleLeaveRoom}
          />
        );
      }

      if (room.status === 'closed') {
        return (
          <div className="mx-auto max-w-2xl px-4 py-10 space-y-5">
            <ScoreBoard room={room} myPlayerId={playerId} />
            <div className="glass-panel rounded-3xl p-7 text-center space-y-4">
              <h2 className="font-display text-2xl font-extrabold text-white">Match Closed</h2>
              <p className="text-sm text-slate-300">
                {room.closedReason || 'The other player left the match.'} Temporary audio recordings have been automatically deleted.
              </p>
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="neon-btn-primary inline-flex items-center justify-center rounded-2xl px-7 py-3.5 text-base font-extrabold text-white cursor-pointer"
              >
                Return to Home
              </button>
            </div>
          </div>
        );
      }

      if (room.status === 'playing' && room.round) {
        const round = room.round;
        const disconnectedOpponent = room.players.find(
          (p) => p.playerId !== playerId && !p.connected
        );

        return (
          <div className="mx-auto max-w-3xl px-4 py-6 sm:py-8 space-y-5">
            {disconnectedOpponent && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/15 px-4 py-3 text-sm font-semibold text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                {disconnectedOpponent.name} temporarily disconnected — waiting for reconnection...
              </div>
            )}

            <ScoreBoard room={room} myPlayerId={playerId} />

            {round.phase === 'singing' &&
              (round.singerId === playerId ? (
                <SingingScreen
                  key={`sing-${room.code}-${round.roundNumber}`}
                  room={room}
                  playerId={playerId}
                  onSingerStatus={handleSingerStatus}
                  onSubmitSong={handleSubmitSong}
                />
              ) : (
                <WaitingTurnScreen room={room} myPlayerId={playerId} />
              ))}

            {round.phase === 'guessing' &&
              (round.guesserId === playerId ? (
                <GuessingScreen
                  key={`guess-${room.code}-${round.roundNumber}`}
                  room={room}
                  playerId={playerId}
                  onUseHint={handleUseHint}
                  onSubmitAnswer={handleSubmitAnswer}
                />
              ) : (
                <WaitingTurnScreen room={room} myPlayerId={playerId} />
              ))}

            {round.phase === 'result' && (
              <ResultScreen
                key={`result-${room.code}-${round.roundNumber}`}
                room={room}
                myPlayerId={playerId}
                onNextRound={handleNextRound}
                onReplayFinished={handleReplayFinished}
              />
            )}
          </div>
        );
      }
    }

    if (view === 'join_room') {
      return (
        <JoinRoomScreen
          onJoin={handleJoinRoom}
          onBack={() => setView('home')}
        />
      );
    }

    return (
      <HomeScreen
        playerName={playerName}
        totalPoints={careerStats.totalPoints}
        creatingRoom={creatingRoom}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={() => setView('join_room')}
        onHowToPlay={() => setView('how_to_play')}
        onLeaderboard={() => setView('leaderboard')}
        onSettings={() => setView('settings')}
      />
    );
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        playerName={playerName}
        totalPoints={displayedPoints}
        connected={connected}
        inRoom={Boolean(room)}
        roomCode={room?.code || ''}
        canChat={canChat}
        isChatOpen={isChatOpen}
        unreadChatCount={unreadChatCount}
        onToggleChat={handleToggleChat}
        onNavigate={(next) => setView(next)}
        onLeaveRoom={handleLeaveRoom}
      />

      {missingServerUrlHint && (
        <div className="mx-auto mt-4 w-full max-w-4xl px-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/15 px-4 py-3 text-xs sm:text-sm text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>
              Unable to connect to the multiplayer server. Ensure the backend service is running and routed at <code className="font-mono font-bold">/socket.io/</code> and <code className="font-mono font-bold">/api/</code> (or set <code className="font-mono font-bold">VITE_SERVER_URL</code> if hosting the backend on a separate origin).
            </span>
          </div>
        </div>
      )}

      <main className="flex-1">{renderMainContent()}</main>

      {canChat && (
        <ChatPanel
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
          messages={chatMessages}
          myPlayerId={playerId}
          opponentName={opponentInRoom?.name || ''}
          opponentConnected={Boolean(opponentInRoom?.connected)}
          typingSenderName={typingSenderName}
          onSendMessage={handleSendChatMessage}
          onTypingChange={handleChatTypingChange}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
