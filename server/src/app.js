import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { AudioStore } from './storage/audioStore.js';
import { RoomManager, GameError } from './game/roomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_DIR = path.resolve(__dirname, '../../client/dist');

function toBuffer(payload) {
  if (!payload) return null;
  if (Buffer.isBuffer(payload)) return payload;
  if (payload instanceof ArrayBuffer) return Buffer.from(payload);
  if (ArrayBuffer.isView(payload)) {
    return Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength);
  }
  if (typeof payload === 'string') {
    return Buffer.from(payload, 'base64');
  }
  return null;
}

export async function createServerApp({
  audioBaseDir,
  sslOptions = null,
  inactivityTimeoutMs,
  disconnectTimeoutMs,
  sweepIntervalMs = 30 * 1000,
  corsOrigin = process.env.CORS_ORIGIN || '*',
} = {}) {
  const allowedOrigin =
    corsOrigin === '*'
      ? '*'
      : corsOrigin
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

  const app = express();
  app.use(
    cors({
      origin: allowedOrigin,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'x-player-id'],
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const audioStore = new AudioStore(audioBaseDir);
  await audioStore.init();

  const roomManager = new RoomManager(audioStore, {
    inactivityTimeoutMs,
    disconnectTimeoutMs,
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: roomManager.rooms.size });
  });

  app.get('/api/leaderboard', (req, res) => {
    const roomCode = req.query.roomCode;
    const sessionLeaderboard = roomManager.getSessionLeaderboard();
    const roomLeaderboard = roomCode ? roomManager.getRoomLeaderboard(String(roomCode)) : [];
    res.json({
      sessionLeaderboard,
      roomLeaderboard,
    });
  });

  app.get('/api/rooms/:code/rounds/:round/audio/:kind', async (req, res) => {
    try {
      const { code, round, kind } = req.params;
      const playerId = String(req.headers['x-player-id'] || req.query.playerId || '');
      roomManager.authorizeAudioAccess({
        roomCode: code,
        roundNumber: Number(round),
        kind,
        playerId,
      });

      const file = await audioStore.readRoundAudio(code.toUpperCase(), Number(round), kind);
      if (!file) {
        return res.status(404).json({ error: 'Audio recording not found.' });
      }

      res.setHeader('Content-Type', file.mimeType || 'audio/wav');
      res.setHeader('Content-Length', file.data.byteLength);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      return res.send(file.data);
    } catch (err) {
      const status = err instanceof GameError ? err.statusCode : 500;
      return res.status(status).json({ error: err.message || 'Failed to load audio.' });
    }
  });

  // Serve built frontend in production when client/dist exists
  if (fs.existsSync(path.join(CLIENT_DIST_DIR, 'index.html'))) {
    app.use(express.static(CLIENT_DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
        return next();
      }
      return res.sendFile(path.join(CLIENT_DIST_DIR, 'index.html'));
    });
  }

  const httpServer = sslOptions
    ? https.createServer(sslOptions, app)
    : http.createServer(app);

  const io = new SocketIOServer(httpServer, {
    maxHttpBufferSize: 16 * 1024 * 1024, // 16 MB for original + reversed audio payloads
    cors: {
      origin: allowedOrigin,
      methods: ['GET', 'POST'],
    },
  });

  function broadcastRoomState(room, extraEvent = null) {
    if (!room) return;
    for (const player of room.players) {
      if (player.socketId && player.connected) {
        const sanitized = roomManager.sanitizeRoomForPlayer(room, player.playerId);
        io.to(player.socketId).emit('room:state', sanitized);
        if (extraEvent) {
          io.to(player.socketId).emit(extraEvent.name, extraEvent.buildPayload(player, sanitized));
        }
      }
    }
  }

  function safeAck(ack, result) {
    if (typeof ack === 'function') {
      ack(result);
    }
  }

  io.on('connection', (socket) => {
    socket.on('room:create', (payload = {}, ack) => {
      try {
        const room = roomManager.createRoom({
          playerId: payload.playerId,
          playerName: payload.playerName,
          maxRounds: payload.maxRounds,
          socketId: socket.id,
        });
        const state = roomManager.sanitizeRoomForPlayer(room, payload.playerId);
        broadcastRoomState(room);
        safeAck(ack, { ok: true, room: state });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('room:join', (payload = {}, ack) => {
      try {
        const room = roomManager.joinRoom({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
          playerName: payload.playerName,
          socketId: socket.id,
        });
        const state = roomManager.sanitizeRoomForPlayer(room, payload.playerId);
        broadcastRoomState(room);
        safeAck(ack, { ok: true, room: state });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('room:reconnect', (payload = {}, ack) => {
      try {
        const room = roomManager.reconnectPlayer({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
          playerName: payload.playerName,
          socketId: socket.id,
        });
        const state = roomManager.sanitizeRoomForPlayer(room, payload.playerId);
        broadcastRoomState(room);
        safeAck(ack, { ok: true, room: state });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('room:leave', async (payload = {}, ack) => {
      try {
        const result = await roomManager.leaveRoom({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
          socketId: socket.id,
        });
        if (result?.room) {
          broadcastRoomState(result.room);
          for (const p of result.room.players) {
            if (p.socketId && p.connected) {
              io.to(p.socketId).emit('room:player_left', {
                playerName: result.playerLeft?.name || 'Opponent',
              });
              if (result.room.status !== 'lobby') {
                io.to(p.socketId).emit('chat:cleared', { roomCode: result.room.code });
              }
            }
          }
        }
        safeAck(ack, { ok: true });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('room:update_settings', (payload = {}, ack) => {
      try {
        const room = roomManager.updateLobbySettings({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
          maxRounds: payload.maxRounds,
          randomizeFirstSinger: payload.randomizeFirstSinger,
        });
        broadcastRoomState(room);
        safeAck(ack, { ok: true });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('room:start', (payload = {}, ack) => {
      try {
        const room = roomManager.startGame({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
        });
        broadcastRoomState(room);
        safeAck(ack, { ok: true });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('round:singer_status', (payload = {}) => {
      try {
        const room = roomManager.updateSingerStatus({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
          status: payload.status,
        });
        broadcastRoomState(room);
      } catch {
        // Ignore transient status updates
      }
    });

    socket.on('round:submit_song', async (payload = {}, ack) => {
      let originalBuffer = toBuffer(payload.originalAudio);
      let reversedBuffer = toBuffer(payload.reversedAudio);
      try {
        const room = await roomManager.submitSong({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
          songTitle: payload.songTitle,
          artistName: payload.artistName,
          durationSec: payload.durationSec,
          originalBuffer,
          originalMimeType: payload.originalMimeType || 'audio/wav',
          reversedBuffer,
          reversedMimeType: payload.reversedMimeType || 'audio/wav',
          originalWaveform: payload.originalWaveform,
          reversedWaveform: payload.reversedWaveform,
        });
        broadcastRoomState(room);
        safeAck(ack, { ok: true });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      } finally {
        // Drop buffer references promptly so GC reclaims temporary audio memory
        originalBuffer = null;
        reversedBuffer = null;
        if (payload) {
          payload.originalAudio = null;
          payload.reversedAudio = null;
        }
      }
    });

    socket.on('round:replay_finished', async (payload = {}, ack) => {
      try {
        const { room, cleanedUp } = await roomManager.markReplayFinished({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
          roundNumber: payload.roundNumber ?? null,
        });
        if (cleanedUp) {
          broadcastRoomState(room);
        }
        safeAck(ack, { ok: true, cleanedUp });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('round:use_hint', (payload = {}, ack) => {
      try {
        const { room, hint, alreadyUnlocked } = roomManager.useHint({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
          expectedLevel: payload.expectedLevel ?? null,
        });
        broadcastRoomState(room);
        safeAck(ack, { ok: true, hint, alreadyUnlocked });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('round:submit_answer', (payload = {}, ack) => {
      try {
        const room = roomManager.submitAnswer({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
          answer: payload.answer,
        });
        broadcastRoomState(room);
        safeAck(ack, { ok: true });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('round:next', async (payload = {}, ack) => {
      try {
        const room = await roomManager.nextRound({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
        });
        broadcastRoomState(room);
        if (room.status === 'finished') {
          for (const p of room.players) {
            if (p.socketId && p.connected) {
              io.to(p.socketId).emit('chat:cleared', { roomCode: room.code });
            }
          }
        }
        safeAck(ack, { ok: true });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('match:play_again', async (payload = {}, ack) => {
      try {
        const room = await roomManager.playAgain({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
        });
        broadcastRoomState(room);
        for (const p of room.players) {
          if (p.socketId && p.connected) {
            io.to(p.socketId).emit('chat:cleared', { roomCode: room.code });
          }
        }
        safeAck(ack, { ok: true });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('chat:send', (payload = {}, ack) => {
      try {
        const { room, message } = roomManager.sendChatMessage({
          roomCode: payload.roomCode,
          playerId: payload.playerId,
          text: payload.text,
        });
        // Deliver exclusively to players in the same room
        for (const p of room.players) {
          if (p.socketId && p.connected) {
            io.to(p.socketId).emit('chat:message', message);
          }
        }
        safeAck(ack, { ok: true, message });
      } catch (err) {
        safeAck(ack, { ok: false, error: err.message });
      }
    });

    socket.on('chat:typing', (payload = {}) => {
      try {
        const room = roomManager._requireRoomAndPlayer(payload.roomCode, payload.playerId);
        if (room.status !== 'lobby' && room.status !== 'playing') return;
        const sender = room.players.find((p) => p.playerId === payload.playerId);
        if (!sender) return;

        for (const p of room.players) {
          if (p.playerId !== payload.playerId && p.socketId && p.connected) {
            io.to(p.socketId).emit('chat:typing', {
              senderId: sender.playerId,
              senderName: sender.name,
              isTyping: Boolean(payload.isTyping),
            });
          }
        }
      } catch {
        // Ignore invalid typing events
      }
    });

    socket.on('leaderboard:get', (payload = {}, ack) => {
      safeAck(ack, {
        ok: true,
        sessionLeaderboard: roomManager.getSessionLeaderboard(),
        roomLeaderboard: payload.roomCode ? roomManager.getRoomLeaderboard(payload.roomCode) : [],
      });
    });

    socket.on('disconnect', () => {
      const room = roomManager.handleDisconnect(socket.id);
      if (room) {
        broadcastRoomState(room);
      }
    });
  });

  // Periodic sweep for abandoned rooms after 10 minutes (default) of inactivity
  const sweepInterval = setInterval(() => {
    roomManager.cleanupAbandonedRooms(Date.now()).catch(() => {});
  }, sweepIntervalMs);
  if (typeof sweepInterval.unref === 'function') {
    sweepInterval.unref();
  }

  async function shutdown() {
    clearInterval(sweepInterval);
    for (const code of Array.from(roomManager.rooms.keys())) {
      await roomManager.deleteRoom(code).catch(() => {});
    }
    await audioStore.deleteAllAudio().catch(() => {});
    io.close();
    if (typeof httpServer.closeAllConnections === 'function') {
      httpServer.closeAllConnections();
    }
    await new Promise((resolve) => httpServer.close(() => resolve()));
  }

  return { app, httpServer, io, roomManager, audioStore, shutdown };
}
