import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { io as createClient } from 'socket.io-client';
import { createServerApp } from '../src/app.js';
import { DEFAULT_INACTIVITY_TIMEOUT_MS } from '../src/game/roomManager.js';

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res) => resolve(res));
  });
}

function makeFakeWav(markerByte, length = 4096) {
  const buf = Buffer.alloc(length, markerByte);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(length - 8, 4);
  buf.write('WAVE', 8);
  return buf;
}

async function exists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

describe('Automatic Audio Deletion & Cleanup', () => {
  let serverBundle;
  let baseUrl;
  let tmpAudioDir;

  before(async () => {
    tmpAudioDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rsc-cleanup-test-'));
    serverBundle = await createServerApp({
      audioBaseDir: tmpAudioDir,
      inactivityTimeoutMs: 10 * 60 * 1000,
      disconnectTimeoutMs: 120,
      sweepIntervalMs: 50,
    });
    await new Promise((resolve) => {
      serverBundle.httpServer.listen(0, '127.0.0.1', resolve);
    });
    const addr = serverBundle.httpServer.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await serverBundle.shutdown();
    await fs.rm(tmpAudioDir, { recursive: true, force: true });
  });

  it('deletes round audio immediately after both players finish original replay and blocks old URLs', { timeout: 10000 }, async () => {
    const p1 = createClient(baseUrl, { transports: ['websocket'] });
    const p2 = createClient(baseUrl, { transports: ['websocket'] });

    try {
      await Promise.all([
        new Promise((r) => p1.on('connect', r)),
        new Promise((r) => p2.on('connect', r)),
      ]);

      const createRes = await emitAck(p1, 'room:create', {
        playerId: 'c1-p1',
        playerName: 'Alice',
        maxRounds: 2,
      });
      const code = createRes.room.code;

      await emitAck(p2, 'room:join', {
        roomCode: code,
        playerId: 'c1-p2',
        playerName: 'Bob',
      });
      await emitAck(p1, 'room:start', { roomCode: code, playerId: 'c1-p1' });

      await emitAck(p1, 'round:submit_song', {
        roomCode: code,
        playerId: 'c1-p1',
        songTitle: 'Shape of You',
        durationSec: 4.0,
        originalAudio: makeFakeWav(0x11),
        reversedAudio: makeFakeWav(0x22),
        originalWaveform: [0.3, 0.9],
        reversedWaveform: [0.9, 0.3],
      });

      await emitAck(p2, 'round:submit_answer', {
        roomCode: code,
        playerId: 'c1-p2',
        answer: 'Shape of You',
      });

      const origUrl = `${baseUrl}/api/rooms/${code}/rounds/1/audio/original`;
      const revUrl = `${baseUrl}/api/rooms/${code}/rounds/1/audio/reversed`;
      const roundDir = path.join(tmpAudioDir, code, 'round-1');

      assert.equal(await exists(roundDir), true);
      assert.equal(serverBundle.audioStore.hasRoundAudio(code, 1), true);
      assert.equal((await fetch(origUrl, { headers: { 'x-player-id': 'c1-p2' } })).status, 200);

      // Only Player 1 finished replay -> audio must still remain for Player 2
      const firstFinish = await emitAck(p1, 'round:replay_finished', {
        roomCode: code,
        playerId: 'c1-p1',
        roundNumber: 1,
      });
      assert.equal(firstFinish.cleanedUp, false);
      assert.equal(await exists(roundDir), true);

      // Player 2 also finishes replay -> both original and reversed audio deleted immediately
      const secondFinish = await emitAck(p2, 'round:replay_finished', {
        roomCode: code,
        playerId: 'c1-p2',
        roundNumber: 1,
      });
      assert.equal(secondFinish.cleanedUp, true);

      assert.equal(await exists(roundDir), false);
      assert.equal(await exists(path.join(tmpAudioDir, code)), false);
      assert.equal(serverBundle.audioStore.hasRoundAudio(code, 1), false);
      assert.equal(serverBundle.audioStore.hasRoomAudio(code), false);

      // Old URLs must now reject access
      const oldOrigRes = await fetch(origUrl, { headers: { 'x-player-id': 'c1-p2' } });
      const oldRevRes = await fetch(revUrl, { headers: { 'x-player-id': 'c1-p2' } });
      assert.equal(oldOrigRes.status, 410);
      assert.equal(oldRevRes.status, 410);

      // Scores, names & leaderboard data are preserved
      const room = serverBundle.roomManager.rooms.get(code);
      assert.equal(room.players.find((p) => p.playerId === 'c1-p1').totalPoints, 10);
      assert.equal(room.players.find((p) => p.playerId === 'c1-p2').totalPoints, 20);
      assert.equal(room.round.originalWaveform.length, 0);
      assert.equal(room.round.reversedWaveform.length, 0);

      const lb = serverBundle.roomManager.getSessionLeaderboard();
      assert.ok(lb.some((r) => r.playerName === 'Alice' && r.totalPoints >= 10));
      assert.ok(lb.some((r) => r.playerName === 'Bob' && r.totalPoints >= 20));
    } finally {
      p1.close();
      p2.close();
    }
  });

  it('deletes all room recordings when a player leaves permanently while preserving leaderboard records', { timeout: 10000 }, async () => {
    const p1 = createClient(baseUrl, { transports: ['websocket'] });
    const p2 = createClient(baseUrl, { transports: ['websocket'] });

    try {
      await Promise.all([
        new Promise((r) => p1.on('connect', r)),
        new Promise((r) => p2.on('connect', r)),
      ]);

      const createRes = await emitAck(p1, 'room:create', {
        playerId: 'c2-p1',
        playerName: 'Nora',
        maxRounds: 4,
      });
      const code = createRes.room.code;

      await emitAck(p2, 'room:join', {
        roomCode: code,
        playerId: 'c2-p2',
        playerName: 'Leo',
      });
      await emitAck(p1, 'room:start', { roomCode: code, playerId: 'c2-p1' });

      await emitAck(p1, 'round:submit_song', {
        roomCode: code,
        playerId: 'c2-p1',
        songTitle: 'Yellow',
        durationSec: 3.5,
        originalAudio: makeFakeWav(0x33),
        reversedAudio: makeFakeWav(0x44),
      });

      const roomDir = path.join(tmpAudioDir, code);
      assert.equal(await exists(roomDir), true);

      // Player 2 leaves permanently mid-match
      await emitAck(p2, 'room:leave', { roomCode: code, playerId: 'c2-p2' });

      assert.equal(await exists(roomDir), false);
      assert.equal(serverBundle.audioStore.hasRoomAudio(code), false);

      // Old URL blocked
      const res = await fetch(`${baseUrl}/api/rooms/${code}/rounds/1/audio/reversed`, {
        headers: { 'x-player-id': 'c2-p1' },
      });
      assert.equal(res.status, 410);

      // Remaining player leaves -> room deleted completely, leaderboard kept
      await emitAck(p1, 'room:leave', { roomCode: code, playerId: 'c2-p1' });
      assert.equal(serverBundle.roomManager.rooms.has(code), false);
      const lb = serverBundle.roomManager.getSessionLeaderboard();
      assert.ok(lb.some((r) => r.playerName === 'Nora'));
      assert.ok(lb.some((r) => r.playerName === 'Leo'));
    } finally {
      p1.close();
      p2.close();
    }
  });

  it('cleans up abandoned rooms after 10 minutes of inactivity and unexpected disconnects', { timeout: 10000 }, async () => {
    assert.equal(DEFAULT_INACTIVITY_TIMEOUT_MS, 10 * 60 * 1000);

    const p1 = createClient(baseUrl, { transports: ['websocket'] });
    const p2 = createClient(baseUrl, { transports: ['websocket'] });

    try {
      await Promise.all([
        new Promise((r) => p1.on('connect', r)),
        new Promise((r) => p2.on('connect', r)),
      ]);

      // Room A: simulate 10 minutes of inactivity while players are still open
      const resA = await emitAck(p1, 'room:create', {
        playerId: 'c3-p1',
        playerName: 'Maya',
        maxRounds: 2,
      });
      const codeA = resA.room.code;
      await emitAck(p2, 'room:join', {
        roomCode: codeA,
        playerId: 'c3-p2',
        playerName: 'Eli',
      });
      await emitAck(p1, 'room:start', { roomCode: codeA, playerId: 'c3-p1' });
      await emitAck(p1, 'round:submit_song', {
        roomCode: codeA,
        playerId: 'c3-p1',
        songTitle: 'Believer',
        durationSec: 3.0,
        originalAudio: makeFakeWav(0x55),
        reversedAudio: makeFakeWav(0x66),
      });

      const roomA = serverBundle.roomManager.rooms.get(codeA);
      // 9m59s idle -> NOT expired yet
      await serverBundle.roomManager.cleanupAbandonedRooms(roomA.updatedAt + (9 * 60 + 59) * 1000);
      assert.equal(serverBundle.roomManager.rooms.has(codeA), true);
      assert.equal(await exists(path.join(tmpAudioDir, codeA)), true);

      // 10m00s idle -> abandoned room & all recordings deleted, leaderboard preserved
      await serverBundle.roomManager.cleanupAbandonedRooms(roomA.updatedAt + 10 * 60 * 1000);
      assert.equal(serverBundle.roomManager.rooms.has(codeA), false);
      assert.equal(await exists(path.join(tmpAudioDir, codeA)), false);
      assert.equal(serverBundle.audioStore.hasRoomAudio(codeA), false);

      const oldUrl = await fetch(`${baseUrl}/api/rooms/${codeA}/rounds/1/audio/reversed`, {
        headers: { 'x-player-id': 'c3-p2' },
      });
      assert.equal(oldUrl.status, 404);

      // Room B: unexpected disconnection of both players triggers automatic cleanup
      const resB = await emitAck(p1, 'room:create', {
        playerId: 'c4-p1',
        playerName: 'Sam',
        maxRounds: 2,
      });
      const codeB = resB.room.code;
      await emitAck(p2, 'room:join', {
        roomCode: codeB,
        playerId: 'c4-p2',
        playerName: 'Kai',
      });
      await emitAck(p1, 'room:start', { roomCode: codeB, playerId: 'c4-p1' });
      await emitAck(p1, 'round:submit_song', {
        roomCode: codeB,
        playerId: 'c4-p1',
        songTitle: 'Closer',
        durationSec: 3.0,
        originalAudio: makeFakeWav(0x77),
        reversedAudio: makeFakeWav(0x88),
      });

      assert.equal(await exists(path.join(tmpAudioDir, codeB)), true);

      // Both players close sockets unexpectedly without calling room:leave
      p1.disconnect();
      p2.disconnect();

      // Wait past disconnectTimeoutMs (120ms configured on test server)
      await new Promise((r) => setTimeout(r, 250));
      assert.equal(serverBundle.roomManager.rooms.has(codeB), false);
      assert.equal(await exists(path.join(tmpAudioDir, codeB)), false);
      assert.equal(serverBundle.audioStore.hasRoomAudio(codeB), false);

      const lb = serverBundle.roomManager.getSessionLeaderboard();
      assert.ok(lb.some((r) => r.playerName === 'Maya'));
      assert.ok(lb.some((r) => r.playerName === 'Sam'));
    } finally {
      p1.close();
      p2.close();
    }
  });
});
