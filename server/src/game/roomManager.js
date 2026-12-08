import crypto from 'node:crypto';
import { generateTitleHints } from './hints.js';
import { isAnswerCorrect } from './validation.js';
import {
  SCORING,
  calculateRoundOutcome,
  getLiveScoreWithPendingHints,
} from './scoring.js';
import { AUDIO_LIMITS } from '../storage/audioStore.js';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALLOWED_ROUND_COUNTS = new Set([2, 4, 6, 8, 10]);
export const DEFAULT_INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
export const DEFAULT_DISCONNECT_TIMEOUT_MS = 2 * 60 * 1000;  // 2 minutes when all players drop
export const CHAT_LIMITS = Object.freeze({
  MAX_LENGTH: 500,
  MAX_STORED_MESSAGES: 200,
  RATE_WINDOW_MS: 4000,
  MAX_MESSAGES_PER_WINDOW: 5,
  MAX_IDENTICAL_STREAK: 3,
});

export class GameError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'GameError';
    this.statusCode = statusCode;
  }
}

export class RoomManager {
  constructor(
    audioStore,
    {
      inactivityTimeoutMs = DEFAULT_INACTIVITY_TIMEOUT_MS,
      disconnectTimeoutMs = DEFAULT_DISCONNECT_TIMEOUT_MS,
    } = {}
  ) {
    this.audioStore = audioStore;
    this.inactivityTimeoutMs = inactivityTimeoutMs;
    this.disconnectTimeoutMs = disconnectTimeoutMs;
    this.rooms = new Map(); // code -> room
    this.socketToPlayer = new Map(); // socketId -> { roomCode, playerId }
    this.sessionStats = new Map(); // playerId -> { playerId, playerName, totalPoints, correctGuesses, wrongGuesses, hintsUsed, matchesPlayed }
    this.cleanupTimers = new Map(); // roomCode -> timeout
  }

  _generateRoomCode() {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      const bytes = crypto.randomBytes(6);
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new GameError('Could not allocate a unique room code. Please try again.', 500);
  }

  _sanitizeName(name) {
    const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!clean) {
      throw new GameError('Player name is required.');
    }
    return clean;
  }

  _sanitizeCode(code) {
    return String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  _createPlayerObject({ playerId, playerName, slot, isHost, socketId }) {
    return {
      playerId,
      name: playerName,
      slot,
      isHost,
      socketId: socketId || null,
      connected: Boolean(socketId),
      lastSeenAt: Date.now(),
      totalPoints: 0,
      preRoundPoints: 0,
      currentRoundPoints: 0,
      correctGuesses: 0,
      wrongGuesses: 0,
      hintsUsed: 0,
      songsSung: 0,
    };
  }

  _touchSessionPlayer(player) {
    const existing = this.sessionStats.get(player.playerId);
    if (existing) {
      existing.playerName = player.name;
      return existing;
    }
    const created = {
      playerId: player.playerId,
      playerName: player.name,
      totalPoints: 0,
      correctGuesses: 0,
      wrongGuesses: 0,
      hintsUsed: 0,
      matchesPlayed: 0,
    };
    this.sessionStats.set(player.playerId, created);
    return created;
  }

  _cancelPendingExpiry(roomCode) {
    const timer = this.cleanupTimers.get(roomCode);
    if (timer) {
      clearTimeout(timer);
      this.cleanupTimers.delete(roomCode);
    }
  }

  _scheduleExpiryIfAllDisconnected(room, delayMs = this.disconnectTimeoutMs) {
    this._cancelPendingExpiry(room.code);
    const anyConnected = room.players.some((p) => p.connected);
    if (anyConnected) return;

    const timer = setTimeout(() => {
      this.deleteRoom(room.code).catch(() => {});
    }, delayMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    this.cleanupTimers.set(room.code, timer);
  }

  /**
   * Deletes all abandoned rooms whose last activity exceeded inactivityTimeoutMs (default 10 minutes),
   * purging their temporary audio while preserving session leaderboard stats.
   */
  async cleanupAbandonedRooms(now = Date.now()) {
    const expiredCodes = [];
    for (const [code, room] of this.rooms.entries()) {
      if (now - room.updatedAt >= this.inactivityTimeoutMs) {
        expiredCodes.push(code);
      }
    }
    for (const code of expiredCodes) {
      await this.deleteRoom(code);
    }
    return expiredCodes;
  }

  async deleteRoom(roomCode) {
    const code = this._sanitizeCode(roomCode);
    this._cancelPendingExpiry(code);
    const room = this.rooms.get(code);
    if (room) {
      if (room.round) {
        this._clearRoundAudioMetadata(room.round);
      }
      this._clearRoomChat(room);
      for (const p of room.players) {
        if (p.socketId) {
          this.socketToPlayer.delete(p.socketId);
        }
      }
      this.rooms.delete(code);
    }
    await this.audioStore.deleteRoomAudio(code);
  }

  _clearRoundAudioMetadata(round) {
    if (!round) return;
    round.originalWaveform = [];
    round.reversedWaveform = [];
    round.audioCleanedUp = true;
    round.replayFinishedBy?.clear?.();
  }

  _clearRoomChat(room) {
    if (!room) return;
    room.chatMessages = [];
    room.chatRateLimiter?.clear?.();
  }

  createRoom({ playerId, playerName, socketId = null, maxRounds = 10 }) {
    if (!playerId) throw new GameError('Missing player session ID.');
    const cleanName = this._sanitizeName(playerName);
    const rounds = ALLOWED_ROUND_COUNTS.has(Number(maxRounds)) ? Number(maxRounds) : 10;

    // Leave any prior room cleanly if creating a new one
    this.removeSocketMapping(socketId);

    const code = this._generateRoomCode();
    const player1 = this._createPlayerObject({
      playerId,
      playerName: cleanName,
      slot: 1,
      isHost: true,
      socketId,
    });
    this._touchSessionPlayer(player1);

    const room = {
      code,
      status: 'lobby', // 'lobby' | 'playing' | 'finished'
      maxRounds: rounds,
      randomizeFirstSinger: false,
      firstSingerId: player1.playerId,
      currentRound: 0,
      players: [player1],
      round: null,
      matchHistory: [],
      chatMessages: [],
      chatRateLimiter: new Map(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    this.rooms.set(code, room);
    if (socketId) {
      this.socketToPlayer.set(socketId, { roomCode: code, playerId });
    }
    return room;
  }

  joinRoom({ roomCode, playerId, playerName, socketId = null }) {
    if (!playerId) throw new GameError('Missing player session ID.');
    const code = this._sanitizeCode(roomCode);
    if (code.length !== 6) {
      throw new GameError('Please enter a valid 6-character room code.');
    }

    const room = this.rooms.get(code);
    if (!room) {
      throw new GameError('Room not found. Check the code and try again.', 404);
    }

    const cleanName = this._sanitizeName(playerName);
    this._cancelPendingExpiry(code);

    // Handle reconnection by existing playerId
    const existing = room.players.find((p) => p.playerId === playerId);
    if (existing) {
      if (existing.socketId && existing.socketId !== socketId) {
        this.socketToPlayer.delete(existing.socketId);
      }
      existing.name = cleanName;
      existing.socketId = socketId;
      existing.connected = Boolean(socketId);
      existing.lastSeenAt = Date.now();
      this._touchSessionPlayer(existing);
      if (socketId) {
        this.socketToPlayer.set(socketId, { roomCode: code, playerId });
      }
      room.updatedAt = Date.now();
      return room;
    }

    // Enforce maximum 2 players strictly
    if (room.players.length >= 2) {
      throw new GameError('Room is full (maximum 2 players allowed).', 403);
    }

    const player2 = this._createPlayerObject({
      playerId,
      playerName: cleanName,
      slot: 2,
      isHost: false,
      socketId,
    });
    this._touchSessionPlayer(player2);
    room.players.push(player2);
    room.updatedAt = Date.now();

    if (socketId) {
      this.socketToPlayer.set(socketId, { roomCode: code, playerId });
    }
    return room;
  }

  reconnectPlayer({ roomCode, playerId, playerName, socketId }) {
    const code = this._sanitizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) {
      throw new GameError('Room no longer exists.', 404);
    }
    const player = room.players.find((p) => p.playerId === playerId);
    if (!player) {
      throw new GameError('You are not a member of this room.', 403);
    }
    this._cancelPendingExpiry(code);
    if (playerName) {
      player.name = this._sanitizeName(playerName);
    }
    if (player.socketId && player.socketId !== socketId) {
      this.socketToPlayer.delete(player.socketId);
    }
    player.socketId = socketId;
    player.connected = true;
    player.lastSeenAt = Date.now();
    this._touchSessionPlayer(player);
    this.socketToPlayer.set(socketId, { roomCode: code, playerId });
    room.updatedAt = Date.now();
    return room;
  }

  removeSocketMapping(socketId) {
    if (!socketId) return null;
    const mapping = this.socketToPlayer.get(socketId);
    if (!mapping) return null;
    this.socketToPlayer.delete(socketId);
    return mapping;
  }

  handleDisconnect(socketId) {
    const mapping = this.removeSocketMapping(socketId);
    if (!mapping) return null;
    const room = this.rooms.get(mapping.roomCode);
    if (!room) return null;

    const player = room.players.find((p) => p.playerId === mapping.playerId);
    if (player && player.socketId === socketId) {
      player.connected = false;
      player.socketId = null;
      player.lastSeenAt = Date.now();
      room.updatedAt = Date.now();
      this._scheduleExpiryIfAllDisconnected(room);
    }
    return room;
  }

  async leaveRoom({ roomCode, playerId, socketId }) {
    const code = this._sanitizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) return null;

    if (socketId) {
      this.socketToPlayer.delete(socketId);
    }

    const idx = room.players.findIndex((p) => p.playerId === playerId);
    if (idx === -1) return null;

    const [removed] = room.players.splice(idx, 1);
    if (removed?.socketId) {
      this.socketToPlayer.delete(removed.socketId);
    }

    if (room.players.length === 0) {
      await this.deleteRoom(code);
      return null;
    }

    // If game was in lobby and creator left, promote remaining player to slot 1 host
    if (room.status === 'lobby') {
      const remaining = room.players[0];
      remaining.slot = 1;
      remaining.isHost = true;
      room.firstSingerId = remaining.playerId;
      room.updatedAt = Date.now();
      await this.audioStore.deleteRoomAudio(code);
      return { room, playerLeft: removed };
    }

    // Player left permanently during/after match: delete all remaining audio immediately
    // while keeping match scores, player names, and leaderboard stats intact.
    await this.audioStore.deleteRoomAudio(code);
    if (room.round) {
      this._clearRoundAudioMetadata(room.round);
    }
    this._clearRoomChat(room);
    if (room.status === 'playing') {
      room.status = 'closed';
      room.closedReason = `${removed.name} left the match.`;
    }
    room.updatedAt = Date.now();
    return { room, playerLeft: removed };
  }

  updateLobbySettings({ roomCode, playerId, maxRounds, randomizeFirstSinger }) {
    const room = this._requireRoomAndPlayer(roomCode, playerId);
    const player = room.players.find((p) => p.playerId === playerId);

    if (!player.isHost) {
      throw new GameError('Only the room creator can change match settings.', 403);
    }
    if (room.status !== 'lobby') {
      throw new GameError('Match settings can only be changed in the lobby.');
    }

    if (maxRounds !== undefined) {
      const parsed = Number(maxRounds);
      if (!ALLOWED_ROUND_COUNTS.has(parsed)) {
        throw new GameError('Allowed round counts are 2, 4, 6, 8, or 10.');
      }
      room.maxRounds = parsed;
    }
    if (randomizeFirstSinger !== undefined) {
      room.randomizeFirstSinger = Boolean(randomizeFirstSinger);
    }
    room.updatedAt = Date.now();
    return room;
  }

  startGame({ roomCode, playerId }) {
    const room = this._requireRoomAndPlayer(roomCode, playerId);
    const caller = room.players.find((p) => p.playerId === playerId);

    if (!caller.isHost) {
      throw new GameError('Only the room creator can start the game.', 403);
    }
    if (room.status !== 'lobby') {
      throw new GameError('Game has already started.');
    }
    if (room.players.length < 2) {
      throw new GameError('Wait for a second player to join before starting.');
    }
    if (room.players.some((p) => !p.connected)) {
      throw new GameError('Both players must be connected to start the game.');
    }

    this._resetMatchMetrics(room);

    // Choose initial singer: Player 1 by default, or random if host enabled randomizeFirstSinger
    if (room.randomizeFirstSinger) {
      const pick = crypto.randomInt(0, 2);
      room.firstSingerId = room.players[pick].playerId;
    } else {
      const p1 = room.players.find((p) => p.slot === 1) || room.players[0];
      room.firstSingerId = p1.playerId;
    }

    for (const p of room.players) {
      const stats = this._touchSessionPlayer(p);
      stats.matchesPlayed += 1;
    }

    room.status = 'playing';
    room.currentRound = 1;
    room.round = this._createRound(room, 1);
    room.updatedAt = Date.now();
    return room;
  }

  _resetMatchMetrics(room) {
    room.matchHistory = [];
    for (const p of room.players) {
      p.totalPoints = 0;
      p.preRoundPoints = 0;
      p.currentRoundPoints = 0;
      p.correctGuesses = 0;
      p.wrongGuesses = 0;
      p.hintsUsed = 0;
      p.songsSung = 0;
    }
  }

  _createRound(room, roundNumber) {
    const isEvenOffset = (roundNumber - 1) % 2 === 0;
    const singer =
      room.players.find((p) =>
        isEvenOffset ? p.playerId === room.firstSingerId : p.playerId !== room.firstSingerId
      ) || room.players[0];
    const guesser = room.players.find((p) => p.playerId !== singer.playerId) || room.players[1];

    for (const p of room.players) {
      p.preRoundPoints = p.totalPoints;
      p.currentRoundPoints = 0;
    }

    return {
      roundNumber,
      singerId: singer.playerId,
      guesserId: guesser.playerId,
      phase: 'singing', // 'singing' | 'guessing' | 'result'
      singerStatus: 'ready', // 'ready' | 'recording' | 'entering_song' | 'processing'
      songTitle: null,
      artistName: null,
      hintPlan: null,
      hintsUsed: 0,
      unlockedHints: [],
      durationSec: 0,
      originalWaveform: [],
      reversedWaveform: [],
      audioCleanedUp: false,
      replayFinishedBy: new Set(),
      submittedAnswer: null,
      isCorrect: null,
      outcome: null,
      startedAt: Date.now(),
    };
  }

  updateSingerStatus({ roomCode, playerId, status }) {
    const room = this._requireRoomAndPlayer(roomCode, playerId);
    if (room.status !== 'playing' || !room.round || room.round.phase !== 'singing') {
      return room;
    }
    if (room.round.singerId !== playerId) {
      throw new GameError('Only the current singer can update recording status.', 403);
    }
    const allowed = new Set(['ready', 'recording', 'entering_song', 'processing']);
    if (!allowed.has(status)) {
      throw new GameError('Invalid singer status.');
    }
    room.round.singerStatus = status;
    room.updatedAt = Date.now();
    return room;
  }

  async submitSong({
    roomCode,
    playerId,
    songTitle,
    artistName = '',
    durationSec,
    originalBuffer,
    originalMimeType,
    reversedBuffer,
    reversedMimeType,
    originalWaveform = [],
    reversedWaveform = [],
  }) {
    const room = this._requireRoomAndPlayer(roomCode, playerId);
    if (room.status !== 'playing' || !room.round) {
      throw new GameError('Match is not currently active.');
    }
    if (room.round.phase !== 'singing') {
      throw new GameError('Song has already been submitted for this round.');
    }
    if (room.round.singerId !== playerId) {
      throw new GameError('It is not your turn to sing.', 403);
    }

    const cleanTitle = String(songTitle || '').trim().replace(/\s+/g, ' ');
    if (!cleanTitle) {
      throw new GameError('Please enter the original song name before submitting.');
    }
    if (cleanTitle.length > 120) {
      throw new GameError('Song title must be 120 characters or fewer.');
    }
    const cleanArtist = String(artistName || '').trim().replace(/\s+/g, ' ').slice(0, 80);

    const parsedDuration = Number(durationSec);
    if (
      !Number.isFinite(parsedDuration) ||
      parsedDuration < AUDIO_LIMITS.MIN_DURATION_SEC ||
      parsedDuration > AUDIO_LIMITS.MAX_DURATION_SEC
    ) {
      throw new GameError('Recording duration must be between 0.5 and 15 seconds.');
    }

    await this.audioStore.saveRoundAudio(
      room.code,
      room.round.roundNumber,
      'original',
      originalBuffer,
      originalMimeType || 'audio/wav'
    );
    await this.audioStore.saveRoundAudio(
      room.code,
      room.round.roundNumber,
      'reversed',
      reversedBuffer,
      reversedMimeType || 'audio/wav'
    );

    const sanitizePeaks = (arr) =>
      Array.isArray(arr)
        ? arr
            .slice(0, 128)
            .map((v) => Math.max(0.04, Math.min(1, Number(v) || 0.04)))
        : [];

    const hintPlan = generateTitleHints(cleanTitle);

    room.round.songTitle = cleanTitle;
    room.round.artistName = cleanArtist;
    room.round.hintPlan = hintPlan;
    room.round.hintsUsed = 0;
    room.round.unlockedHints = [];
    room.round.durationSec = Number(parsedDuration.toFixed(2));
    room.round.originalWaveform = sanitizePeaks(originalWaveform);
    room.round.reversedWaveform = sanitizePeaks(reversedWaveform);
    room.round.audioCleanedUp = false;
    room.round.replayFinishedBy = new Set();
    room.round.phase = 'guessing';
    room.round.singerStatus = 'submitted';
    room.updatedAt = Date.now();

    return room;
  }

  /**
   * Records that a player finished replaying the original performance on the Result screen.
   * Once all connected players finish replaying, deletes both original and reversed audio
   * files immediately from server storage while preserving scores and round results.
   */
  async markReplayFinished({ roomCode, playerId, roundNumber = null }) {
    const room = this._requireRoomAndPlayer(roomCode, playerId);
    if (room.status !== 'playing' || !room.round || room.round.phase !== 'result') {
      return { room, cleanedUp: false };
    }
    const round = room.round;
    if (roundNumber !== null && Number(roundNumber) !== round.roundNumber) {
      return { room, cleanedUp: false };
    }

    round.replayFinishedBy.add(playerId);
    room.updatedAt = Date.now();

    if (round.audioCleanedUp) {
      return { room, cleanedUp: true };
    }

    const connectedPlayers = room.players.filter((p) => p.connected);
    const allConnectedFinished =
      connectedPlayers.length > 0 &&
      connectedPlayers.every((p) => round.replayFinishedBy.has(p.playerId));

    if (allConnectedFinished) {
      await this.audioStore.deleteRoundAudio(room.code, round.roundNumber);
      this._clearRoundAudioMetadata(round);
      return { room, cleanedUp: true };
    }

    return { room, cleanedUp: false };
  }

  useHint({ roomCode, playerId, expectedLevel = null }) {
    const room = this._requireRoomAndPlayer(roomCode, playerId);
    if (room.status !== 'playing' || !room.round) {
      throw new GameError('Match is not currently active.');
    }
    if (room.round.phase !== 'guessing') {
      throw new GameError('Hints can only be used during the guessing phase.');
    }
    if (room.round.guesserId !== playerId) {
      throw new GameError('Only the guessing player can use hints.', 403);
    }

    const round = room.round;
    const maxHints = round.hintPlan?.maxHints ?? 0;

    // Idempotent handling if client retries the same hint level
    if (expectedLevel !== null && Number(expectedLevel) <= round.hintsUsed) {
      return { room, hint: round.unlockedHints[Number(expectedLevel) - 1] || null, alreadyUnlocked: true };
    }

    if (round.hintsUsed >= maxHints || round.hintsUsed >= SCORING.MAX_HINTS_PER_ROUND) {
      throw new GameError('No more hints are available for this song.');
    }

    const nextLevel = round.hintsUsed + 1;
    const hintObj = round.hintPlan.hints[nextLevel - 1];
    if (!hintObj) {
      throw new GameError('Hint could not be generated.');
    }

    round.hintsUsed = nextLevel;
    round.unlockedHints.push(hintObj);

    const guesser = room.players.find((p) => p.playerId === round.guesserId);
    if (guesser) {
      guesser.hintsUsed += 1;
      guesser.totalPoints = getLiveScoreWithPendingHints(guesser.preRoundPoints, round.hintsUsed);
      const stats = this._touchSessionPlayer(guesser);
      stats.hintsUsed += 1;
    }

    room.updatedAt = Date.now();
    return { room, hint: hintObj, alreadyUnlocked: false };
  }

  submitAnswer({ roomCode, playerId, answer }) {
    const room = this._requireRoomAndPlayer(roomCode, playerId);
    if (room.status !== 'playing' || !room.round) {
      throw new GameError('Match is not currently active.');
    }
    if (room.round.phase !== 'guessing') {
      throw new GameError('Answer has already been submitted for this round.');
    }
    if (room.round.guesserId !== playerId) {
      throw new GameError('Only the guessing player can submit an answer.', 403);
    }
    if (room.round.submittedAnswer !== null) {
      throw new GameError('Answer has already been submitted for this round.');
    }

    const cleanGuess = String(answer || '').trim().replace(/\s+/g, ' ');
    if (!cleanGuess) {
      throw new GameError('Please enter your song guess before submitting.');
    }

    const round = room.round;
    const isCorrect = isAnswerCorrect(cleanGuess, round.songTitle);

    const singer = room.players.find((p) => p.playerId === round.singerId);
    const guesser = room.players.find((p) => p.playerId === round.guesserId);

    const outcome = calculateRoundOutcome({
      singerPreRoundScore: singer.preRoundPoints,
      guesserPreRoundScore: guesser.preRoundPoints,
      isCorrect,
      hintsUsed: round.hintsUsed,
    });

    singer.totalPoints = outcome.singerNewTotal;
    singer.currentRoundPoints = outcome.singerPointsEarned;
    singer.songsSung += 1;

    guesser.totalPoints = outcome.guesserNewTotal;
    guesser.currentRoundPoints = outcome.guesserNetChange;
    if (isCorrect) {
      guesser.correctGuesses += 1;
    } else {
      guesser.wrongGuesses += 1;
    }

    // Update persistent session leaderboard totals
    const singerStats = this._touchSessionPlayer(singer);
    singerStats.totalPoints += outcome.singerPointsEarned;

    const guesserStats = this._touchSessionPlayer(guesser);
    // Add the exact net delta vs pre-round score (never double-counting hint penalty)
    guesserStats.totalPoints = Math.max(0, guesserStats.totalPoints + outcome.guesserNetChange);
    if (isCorrect) {
      guesserStats.correctGuesses += 1;
    } else {
      guesserStats.wrongGuesses += 1;
    }

    round.submittedAnswer = cleanGuess;
    round.isCorrect = isCorrect;
    round.outcome = outcome;
    round.phase = 'result';
    room.updatedAt = Date.now();

    room.matchHistory.push({
      roundNumber: round.roundNumber,
      singerId: singer.playerId,
      singerName: singer.name,
      guesserId: guesser.playerId,
      guesserName: guesser.name,
      isCorrect,
      hintsUsed: round.hintsUsed,
      singerPointsEarned: outcome.singerPointsEarned,
      guesserNetChange: outcome.guesserNetChange,
    });

    return room;
  }

  async nextRound({ roomCode, playerId }) {
    const room = this._requireRoomAndPlayer(roomCode, playerId);
    if (room.status !== 'playing' || !room.round) {
      throw new GameError('No active match found.');
    }
    if (room.round.phase !== 'result') {
      throw new GameError('Complete the current round before continuing.');
    }

    const finishedRoundNumber = room.round.roundNumber;
    // Clean up previous round's temporary recordings immediately
    await this.audioStore.deleteRoundAudio(room.code, finishedRoundNumber);
    this._clearRoundAudioMetadata(room.round);

    if (finishedRoundNumber >= room.maxRounds) {
      await this.audioStore.deleteRoomAudio(room.code);
      this._clearRoomChat(room);
      room.status = 'finished';
      room.round = null;
      room.updatedAt = Date.now();
      return room;
    }

    const nextNumber = finishedRoundNumber + 1;
    room.currentRound = nextNumber;
    room.round = this._createRound(room, nextNumber);
    room.updatedAt = Date.now();
    return room;
  }

  async playAgain({ roomCode, playerId }) {
    const room = this._requireRoomAndPlayer(roomCode, playerId);
    if (room.players.length < 2) {
      throw new GameError('Both players are needed to play again.');
    }

    await this.audioStore.deleteRoomAudio(room.code);
    this._clearRoomChat(room);
    this._resetMatchMetrics(room);

    if (room.randomizeFirstSinger) {
      const pick = crypto.randomInt(0, 2);
      room.firstSingerId = room.players[pick].playerId;
    } else {
      const p1 = room.players.find((p) => p.slot === 1) || room.players[0];
      room.firstSingerId = p1.playerId;
    }

    for (const p of room.players) {
      const stats = this._touchSessionPlayer(p);
      stats.matchesPlayed += 1;
    }

    room.status = 'playing';
    room.currentRound = 1;
    room.round = this._createRound(room, 1);
    room.updatedAt = Date.now();
    return room;
  }

  sendChatMessage({ roomCode, playerId, text, now = Date.now() }) {
    const room = this._requireRoomAndPlayer(roomCode, playerId);
    if (room.status !== 'lobby' && room.status !== 'playing') {
      throw new GameError('Chat is only available during an active room or match.');
    }

    const player = room.players.find((p) => p.playerId === playerId);
    const cleanText = String(text || '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim();

    if (!cleanText) {
      throw new GameError('Message cannot be empty.');
    }
    if (cleanText.length > CHAT_LIMITS.MAX_LENGTH) {
      throw new GameError(`Message cannot exceed ${CHAT_LIMITS.MAX_LENGTH} characters.`);
    }

    // Rate limiting against rapid bursts
    const recentTimestamps = (room.chatRateLimiter.get(playerId) || []).filter(
      (ts) => now - ts < CHAT_LIMITS.RATE_WINDOW_MS
    );
    if (recentTimestamps.length >= CHAT_LIMITS.MAX_MESSAGES_PER_WINDOW) {
      throw new GameError('You are sending messages too fast. Please slow down.', 429);
    }

    // Basic repeated identical message spam check
    const recentSame = room.chatMessages.slice(-CHAT_LIMITS.MAX_IDENTICAL_STREAK);
    if (
      recentSame.length === CHAT_LIMITS.MAX_IDENTICAL_STREAK &&
      recentSame.every(
        (m) =>
          m.senderId === playerId &&
          m.text.toLowerCase() === cleanText.toLowerCase() &&
          now - m.timestamp < 10000
      )
    ) {
      throw new GameError('Please avoid repeating the same message.', 429);
    }

    recentTimestamps.push(now);
    room.chatRateLimiter.set(playerId, recentTimestamps);

    const message = {
      id: crypto.randomUUID(),
      senderId: player.playerId,
      senderName: player.name,
      senderSlot: player.slot,
      text: cleanText,
      timestamp: now,
    };

    room.chatMessages.push(message);
    if (room.chatMessages.length > CHAT_LIMITS.MAX_STORED_MESSAGES) {
      room.chatMessages.splice(0, room.chatMessages.length - CHAT_LIMITS.MAX_STORED_MESSAGES);
    }
    room.updatedAt = now;

    return { room, message };
  }

  /**
   * Authorizes audio download requests strictly by room membership, round phase, and role.
   * Never exposes the original recording to the guessing player before the round ends.
   */
  authorizeAudioAccess({ roomCode, roundNumber, kind, playerId }) {
    const code = this._sanitizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) {
      throw new GameError('Room not found.', 404);
    }
    const player = room.players.find((p) => p.playerId === playerId);
    if (!player) {
      throw new GameError('Unauthorized room access.', 403);
    }
    if (!room.round || room.round.roundNumber !== Number(roundNumber)) {
      throw new GameError('Audio for this round is no longer available.', 404);
    }
    if (room.round.audioCleanedUp) {
      throw new GameError('Recording has been automatically deleted after playback.', 410);
    }

    if (kind === 'original') {
      const isSinger = room.round.singerId === playerId;
      const isRoundEnded = room.round.phase === 'result';
      if (!isSinger && !isRoundEnded) {
        throw new GameError('Original recording is locked until the answer is submitted.', 403);
      }
      return true;
    }

    if (kind === 'reversed') {
      if (room.round.phase !== 'guessing' && room.round.phase !== 'result') {
        throw new GameError('Reversed recording is not ready yet.', 403);
      }
      return true;
    }

    throw new GameError('Invalid audio type.', 400);
  }

  /**
   * Produces a player-specific, leak-proof view of the room state.
   */
  sanitizeRoomForPlayer(room, viewerPlayerId) {
    const viewer = room.players.find((p) => p.playerId === viewerPlayerId);
    const round = room.round;

    const sanitizePlayer = (p) => {
      const session = this.sessionStats.get(p.playerId);
      // Do not expose guesser's mid-round pending hint deduction to the singer via score drop!
      let visibleTotalPoints = p.totalPoints;
      if (round && round.phase === 'guessing' && viewerPlayerId === round.singerId && p.playerId === round.guesserId) {
        visibleTotalPoints = p.preRoundPoints;
      }

      return {
        playerId: p.playerId,
        name: p.name,
        slot: p.slot,
        isHost: p.isHost,
        connected: p.connected,
        totalPoints: visibleTotalPoints,
        currentRoundPoints: p.currentRoundPoints,
        correctGuesses: p.correctGuesses,
        wrongGuesses: p.wrongGuesses,
        hintsUsed:
          round && round.phase === 'guessing' && viewerPlayerId === round.singerId && p.playerId === round.guesserId
            ? p.hintsUsed - round.hintsUsed
            : p.hintsUsed,
        songsSung: p.songsSung,
        matchesPlayed: session?.matchesPlayed ?? 1,
      };
    };

    let sanitizedRound = null;
    if (round) {
      const isSinger = viewerPlayerId === round.singerId;
      const isGuesser = viewerPlayerId === round.guesserId;
      const isResult = round.phase === 'result';

      const base = {
        roundNumber: round.roundNumber,
        singerId: round.singerId,
        guesserId: round.guesserId,
        phase: round.phase,
        singerStatus: round.singerStatus,
        durationSec: round.durationSec,
        maxHints: round.hintPlan?.maxHints ?? 0,
      };

      if (round.phase === 'guessing') {
        base.reversedWaveform = round.reversedWaveform;
        base.reversedAudioUrl = round.audioCleanedUp
          ? null
          : `/api/rooms/${room.code}/rounds/${round.roundNumber}/audio/reversed`;

        if (isGuesser) {
          base.hintsUsed = round.hintsUsed;
          base.hintDeduction = round.hintsUsed * SCORING.HINT_COST;
          base.unlockedHints = round.unlockedHints;
        }
        if (isSinger) {
          base.songTitle = round.songTitle;
          base.artistName = round.artistName;
          base.originalWaveform = round.originalWaveform;
          base.originalAudioUrl = round.audioCleanedUp
            ? null
            : `/api/rooms/${room.code}/rounds/${round.roundNumber}/audio/original`;
        }
      } else if (isResult) {
        base.songTitle = round.songTitle;
        base.artistName = round.artistName;
        base.hintsUsed = round.hintsUsed;
        base.hintDeduction = round.hintsUsed * SCORING.HINT_COST;
        base.unlockedHints = round.unlockedHints;
        base.submittedAnswer = round.submittedAnswer;
        base.isCorrect = round.isCorrect;
        base.outcome = round.outcome;
        base.audioCleanedUp = Boolean(round.audioCleanedUp);
        base.originalWaveform = round.originalWaveform;
        base.reversedWaveform = round.reversedWaveform;
        base.originalAudioUrl = round.audioCleanedUp
          ? null
          : `/api/rooms/${room.code}/rounds/${round.roundNumber}/audio/original`;
        base.reversedAudioUrl = round.audioCleanedUp
          ? null
          : `/api/rooms/${room.code}/rounds/${round.roundNumber}/audio/reversed`;
      }

      sanitizedRound = base;
    }

    let matchResult = null;
    if (room.status === 'finished' || room.status === 'closed') {
      const sorted = [...room.players].sort((a, b) => b.totalPoints - a.totalPoints);
      const isTie = sorted.length === 2 && sorted[0].totalPoints === sorted[1].totalPoints;
      matchResult = {
        isTie,
        winnerId: isTie ? null : sorted[0]?.playerId || null,
        winnerName: isTie ? null : sorted[0]?.name || null,
      };
    }

    return {
      code: room.code,
      status: room.status,
      closedReason: room.closedReason || null,
      maxRounds: room.maxRounds,
      randomizeFirstSinger: room.randomizeFirstSinger,
      currentRound: room.currentRound,
      players: room.players.map(sanitizePlayer),
      myPlayerId: viewer?.playerId || null,
      round: sanitizedRound,
      matchResult,
      matchHistory: room.matchHistory,
      chatMessages: room.chatMessages || [],
    };
  }

  getRoomLeaderboard(roomCode) {
    const code = this._sanitizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) return [];

    const rows = room.players.map((p) => {
      const session = this.sessionStats.get(p.playerId);
      return {
        playerId: p.playerId,
        playerName: p.name,
        totalPoints: p.totalPoints,
        correctGuesses: p.correctGuesses,
        wrongGuesses: p.wrongGuesses,
        hintsUsed: p.hintsUsed,
        matchesPlayed: session?.matchesPlayed ?? 1,
      };
    });

    rows.sort(
      (a, b) =>
        b.totalPoints - a.totalPoints ||
        b.correctGuesses - a.correctGuesses ||
        a.hintsUsed - b.hintsUsed
    );
    return rows.map((row, index) => ({ ...row, rank: index + 1 }));
  }

  getSessionLeaderboard() {
    const rows = Array.from(this.sessionStats.values()).map((entry) => ({
      playerId: entry.playerId,
      playerName: entry.playerName,
      totalPoints: entry.totalPoints,
      correctGuesses: entry.correctGuesses,
      wrongGuesses: entry.wrongGuesses,
      hintsUsed: entry.hintsUsed,
      matchesPlayed: entry.matchesPlayed,
    }));

    rows.sort(
      (a, b) =>
        b.totalPoints - a.totalPoints ||
        b.correctGuesses - a.correctGuesses ||
        a.hintsUsed - b.hintsUsed
    );
    return rows.map((row, index) => ({ ...row, rank: index + 1 }));
  }

  _requireRoomAndPlayer(roomCode, playerId) {
    const code = this._sanitizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) {
      throw new GameError('Room not found.', 404);
    }
    const exists = room.players.some((p) => p.playerId === playerId);
    if (!exists) {
      throw new GameError('You are not a participant in this room.', 403);
    }
    return room;
  }
}
