import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { io as createClient } from 'socket.io-client';
import { createServerApp } from '../src/app.js';

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res) => resolve(res));
  });
}

function makeFakeWav(markerByte, length = 4096) {
  const buf = Buffer.alloc(length, markerByte);
  // Minimal RIFF/WAV header signature
  buf.write('RIFF', 0);
  buf.writeUInt32LE(length - 8, 4);
  buf.write('WAVE', 8);
  return buf;
}

describe('Multiplayer Socket & Audio Security Integration', () => {
  let serverBundle;
  let baseUrl;
  let tmpAudioDir;

  before(async () => {
    tmpAudioDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rsc-test-audio-'));
    serverBundle = await createServerApp({ audioBaseDir: tmpAudioDir });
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

  it('plays full 2-round multiplayer match with audio hiding, hints, turns, and cleanup', { timeout: 10000 }, async () => {
    const p1 = createClient(baseUrl, { transports: ['websocket'] });
    const p2 = createClient(baseUrl, { transports: ['websocket'] });
    const p3 = createClient(baseUrl, { transports: ['websocket'] });

    try {
      await Promise.all([
        new Promise((r) => p1.on('connect', r)),
        new Promise((r) => p2.on('connect', r)),
        new Promise((r) => p3.on('connect', r)),
      ]);

      const p1States = [];
      const p2States = [];
      p1.on('room:state', (s) => p1States.push(s));
      p2.on('room:state', (s) => p2States.push(s));

      // Create room (2 rounds)
      const createRes = await emitAck(p1, 'room:create', {
        playerId: 'p1-id',
        playerName: 'Alice',
        maxRounds: 2,
      });
      assert.equal(createRes.ok, true);
      const code = createRes.room.code;
      assert.equal(code.length, 6);

      // Join room as P2
      const joinRes = await emitAck(p2, 'room:join', {
        roomCode: code,
        playerId: 'p2-id',
        playerName: 'Bob',
      });
      assert.equal(joinRes.ok, true);
      assert.equal(joinRes.room.players.length, 2);

      // Reject 3rd player
      const thirdRes = await emitAck(p3, 'room:join', {
        roomCode: code,
        playerId: 'p3-id',
        playerName: 'Charlie',
      });
      assert.equal(thirdRes.ok, false);
      assert.match(thirdRes.error, /full/i);

      // Non-host cannot start
      const badStart = await emitAck(p2, 'room:start', { roomCode: code, playerId: 'p2-id' });
      assert.equal(badStart.ok, false);

      // Host starts game
      const startRes = await emitAck(p1, 'room:start', { roomCode: code, playerId: 'p1-id' });
      assert.equal(startRes.ok, true);

      await new Promise((r) => setTimeout(r, 50));
      const round1P1 = p1States[p1States.length - 1];
      assert.equal(round1P1.currentRound, 1);
      assert.equal(round1P1.round.singerId, 'p1-id');
      assert.equal(round1P1.round.guesserId, 'p2-id');

      const origWav = makeFakeWav(0x11);
      const revWav = makeFakeWav(0x99);

      // Wrong player cannot submit song
      const wrongTurn = await emitAck(p2, 'round:submit_song', {
        roomCode: code,
        playerId: 'p2-id',
        songTitle: 'Shape of You',
        durationSec: 4.5,
        originalAudio: origWav,
        reversedAudio: revWav,
      });
      assert.equal(wrongTurn.ok, false);

      // P1 submits song
      const submitRes = await emitAck(p1, 'round:submit_song', {
        roomCode: code,
        playerId: 'p1-id',
        songTitle: 'Shape of You',
        artistName: 'Ed Sheeran',
        durationSec: 4.5,
        originalAudio: origWav,
        originalMimeType: 'audio/wav',
        reversedAudio: revWav,
        reversedMimeType: 'audio/wav',
        originalWaveform: [0.2, 0.8],
        reversedWaveform: [0.8, 0.2],
      });
      assert.equal(submitRes.ok, true);

      await new Promise((r) => setTimeout(r, 50));
      const p2GuessState = p2States[p2States.length - 1];
      assert.equal(p2GuessState.round.phase, 'guessing');
      assert.equal(p2GuessState.round.songTitle, undefined);
      assert.equal(p2GuessState.round.artistName, undefined);
      assert.equal(p2GuessState.round.originalAudioUrl, undefined);
      assert.ok(p2GuessState.round.reversedAudioUrl);

      // Verify original audio is 403 Forbidden to guesser before submission
      const forbiddenOrig = await fetch(`${baseUrl}${p2GuessState.round.reversedAudioUrl.replace('/reversed', '/original')}`, {
        headers: { 'x-player-id': 'p2-id' },
      });
      assert.equal(forbiddenOrig.status, 403);

      // Verify reversed audio is 200 OK to guesser
      const okRev = await fetch(`${baseUrl}${p2GuessState.round.reversedAudioUrl}`, {
        headers: { 'x-player-id': 'p2-id' },
      });
      assert.equal(okRev.status, 200);
      const revDownloaded = Buffer.from(await okRev.arrayBuffer());
      assert.equal(Buffer.compare(revDownloaded, revWav), 0);

      // Use Hint 1 and test idempotency (duplicate hint level 1 not charged twice)
      const h1 = await emitAck(p2, 'round:use_hint', { roomCode: code, playerId: 'p2-id', expectedLevel: 1 });
      assert.equal(h1.ok, true);
      assert.equal(h1.hint.maskedText, 'S _ _ _ _   _ _   _ _ _');

      const h1Dup = await emitAck(p2, 'round:use_hint', { roomCode: code, playerId: 'p2-id', expectedLevel: 1 });
      assert.equal(h1Dup.ok, true);
      assert.equal(h1Dup.alreadyUnlocked, true);

      const h2 = await emitAck(p2, 'round:use_hint', { roomCode: code, playerId: 'p2-id', expectedLevel: 2 });
      assert.equal(h2.ok, true);
      assert.equal(h2.hint.maskedText, 'S H _ _ _   _ _   _ _ _');

      await new Promise((r) => setTimeout(r, 50));
      // Singer must NOT see guesser's hints before result
      const p1DuringGuess = p1States[p1States.length - 1];
      assert.equal(p1DuringGuess.round.hintsUsed, undefined);
      assert.equal(p1DuringGuess.round.unlockedHints, undefined);

      // P2 submits formatted answer
      const ansRes = await emitAck(p2, 'round:submit_answer', {
        roomCode: code,
        playerId: 'p2-id',
        answer: '  SHAPE   of  you! ',
      });
      assert.equal(ansRes.ok, true);

      // Duplicate answer submission rejected
      const dupAns = await emitAck(p2, 'round:submit_answer', {
        roomCode: code,
        playerId: 'p2-id',
        answer: 'Shape of You',
      });
      assert.equal(dupAns.ok, false);

      await new Promise((r) => setTimeout(r, 50));
      const p2Result = p2States[p2States.length - 1];
      assert.equal(p2Result.round.phase, 'result');
      assert.equal(p2Result.round.isCorrect, true);
      assert.equal(p2Result.round.songTitle, 'Shape of You');
      assert.equal(p2Result.round.artistName, 'Ed Sheeran');
      assert.equal(p2Result.players.find((p) => p.playerId === 'p1-id').totalPoints, 10);
      assert.equal(p2Result.players.find((p) => p.playerId === 'p2-id').totalPoints, 10);

      // Original audio is now unlocked for guesser
      const unlockedOrig = await fetch(`${baseUrl}${p2Result.round.originalAudioUrl}`, {
        headers: { 'x-player-id': 'p2-id' },
      });
      assert.equal(unlockedOrig.status, 200);
      const origDownloaded = Buffer.from(await unlockedOrig.arrayBuffer());
      assert.equal(Buffer.compare(origDownloaded, origWav), 0);

      // Next round cleans up Round 1 files & switches roles
      const nextRes = await emitAck(p1, 'round:next', { roomCode: code, playerId: 'p1-id' });
      assert.equal(nextRes.ok, true);

      const round1DirExists = await fs
        .access(path.join(tmpAudioDir, code, 'round-1'))
        .then(() => true)
        .catch(() => false);
      assert.equal(round1DirExists, false);

      await new Promise((r) => setTimeout(r, 50));
      const round2State = p2States[p2States.length - 1];
      assert.equal(round2State.currentRound, 2);
      assert.equal(round2State.round.singerId, 'p2-id');
      assert.equal(round2State.round.guesserId, 'p1-id');

      // Round 2: P2 sings, P1 guesses wrong
      await emitAck(p2, 'round:submit_song', {
        roomCode: code,
        playerId: 'p2-id',
        songTitle: 'Bohemian Rhapsody',
        durationSec: 5.0,
        originalAudio: origWav,
        reversedAudio: revWav,
      });
      await emitAck(p1, 'round:submit_answer', {
        roomCode: code,
        playerId: 'p1-id',
        answer: 'Stairway to Heaven',
      });

      // Advance past final round -> match finished
      await emitAck(p1, 'round:next', { roomCode: code, playerId: 'p1-id' });
      await new Promise((r) => setTimeout(r, 50));
      const finalState = p1States[p1States.length - 1];
      assert.equal(finalState.status, 'finished');
      // P2 got 10 (R1) + 10 (R2 singer) = 20; P1 got 10 (R1 singer) + 0 (R2 wrong) = 10
      assert.equal(finalState.matchResult.winnerId, 'p2-id');
      assert.equal(finalState.matchResult.winnerName, 'Bob');

      // Leaderboard never leaks song titles or audio URLs
      const lbRes = await emitAck(p1, 'leaderboard:get', { roomCode: code });
      assert.equal(lbRes.ok, true);
      const lbJson = JSON.stringify(lbRes);
      assert.equal(lbJson.includes('Shape of You'), false);
      assert.equal(lbJson.includes('Bohemian Rhapsody'), false);
      assert.equal(lbJson.includes('/audio/'), false);
    } finally {
      p1.close();
      p2.close();
      p3.close();
    }
  });
});
