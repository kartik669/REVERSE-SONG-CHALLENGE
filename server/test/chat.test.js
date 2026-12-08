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
  buf.write('RIFF', 0);
  buf.writeUInt32LE(length - 8, 4);
  buf.write('WAVE', 8);
  return buf;
}

describe('Real-Time Multiplayer Room Chat', () => {
  let serverBundle;
  let baseUrl;
  let tmpAudioDir;

  before(async () => {
    tmpAudioDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rsc-chat-test-'));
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

  it('delivers chat and typing exclusively within the same room, enforces limits, and clears on match end/leave', { timeout: 10000 }, async () => {
    const p1 = createClient(baseUrl, { transports: ['websocket'] });
    const p2 = createClient(baseUrl, { transports: ['websocket'] });
    const p3 = createClient(baseUrl, { transports: ['websocket'] });

    try {
      await Promise.all([
        new Promise((r) => p1.on('connect', r)),
        new Promise((r) => p2.on('connect', r)),
        new Promise((r) => p3.on('connect', r)),
      ]);

      const p1Msgs = [];
      const p2Msgs = [];
      const p3Msgs = [];
      const p1Typing = [];
      const p2Typing = [];
      const p3Typing = [];
      const p1Cleared = [];
      const p2Cleared = [];

      p1.on('chat:message', (m) => p1Msgs.push(m));
      p2.on('chat:message', (m) => p2Msgs.push(m));
      p3.on('chat:message', (m) => p3Msgs.push(m));
      p1.on('chat:typing', (t) => p1Typing.push(t));
      p2.on('chat:typing', (t) => p2Typing.push(t));
      p3.on('chat:typing', (t) => p3Typing.push(t));
      p1.on('chat:cleared', (c) => p1Cleared.push(c));
      p2.on('chat:cleared', (c) => p2Cleared.push(c));

      // Room A: p1 & p2
      const roomARes = await emitAck(p1, 'room:create', {
        playerId: 'chat-p1',
        playerName: 'Alice',
        maxRounds: 2,
      });
      const codeA = roomARes.room.code;
      await emitAck(p2, 'room:join', {
        roomCode: codeA,
        playerId: 'chat-p2',
        playerName: 'Bob',
      });

      // Room B: p3
      const roomBRes = await emitAck(p3, 'room:create', {
        playerId: 'chat-p3',
        playerName: 'Charlie',
        maxRounds: 2,
      });
      const codeB = roomBRes.room.code;
      assert.notEqual(codeA, codeB);

      // Typing indicator isolated to opponent in Room A
      p1.emit('chat:typing', { roomCode: codeA, playerId: 'chat-p1', isTyping: true });
      await new Promise((r) => setTimeout(r, 50));
      assert.equal(p2Typing.length, 1);
      assert.equal(p2Typing[0].senderName, 'Alice');
      assert.equal(p2Typing[0].isTyping, true);
      assert.equal(p1Typing.length, 0);
      assert.equal(p3Typing.length, 0);

      // Empty message rejected
      const emptyRes = await emitAck(p1, 'chat:send', {
        roomCode: codeA,
        playerId: 'chat-p1',
        text: '    ',
      });
      assert.equal(emptyRes.ok, false);

      // >500 character message rejected
      const tooLongRes = await emitAck(p1, 'chat:send', {
        roomCode: codeA,
        playerId: 'chat-p1',
        text: 'a'.repeat(501),
      });
      assert.equal(tooLongRes.ok, false);

      // Exact 500-char message accepted
      const exact500 = await emitAck(p1, 'chat:send', {
        roomCode: codeA,
        playerId: 'chat-p1',
        text: 'a'.repeat(500),
      });
      assert.equal(exact500.ok, true);

      // Unauthorized user from Room B cannot send into Room A
      const intruderRes = await emitAck(p3, 'chat:send', {
        roomCode: codeA,
        playerId: 'chat-p3',
        text: 'Sneaking in!',
      });
      assert.equal(intruderRes.ok, false);

      // Valid message in Room A goes to p1 & p2 only, never p3
      const msgRes = await emitAck(p2, 'chat:send', {
        roomCode: codeA,
        playerId: 'chat-p2',
        text: 'Good luck!',
      });
      assert.equal(msgRes.ok, true);
      await new Promise((r) => setTimeout(r, 50));
      assert.equal(p1Msgs.length, 2);
      assert.equal(p2Msgs.length, 2);
      assert.equal(p3Msgs.length, 0);
      assert.equal(p1Msgs[1].senderName, 'Bob');
      assert.equal(p1Msgs[1].text, 'Good luck!');
      assert.ok(typeof p1Msgs[1].timestamp === 'number');

      // Basic spam rate limiting blocks rapid flood (>5 messages in 4s window)
      for (let i = 0; i < 4; i++) {
        await emitAck(p1, 'chat:send', {
          roomCode: codeA,
          playerId: 'chat-p1',
          text: `Burst message ${i}`,
        });
      }
      const spamRes = await emitAck(p1, 'chat:send', {
        roomCode: codeA,
        playerId: 'chat-p1',
        text: 'Burst overflow!',
      });
      assert.equal(spamRes.ok, false);
      assert.match(spamRes.error, /fast|slow/i);

      // Play through 2-round match -> chat clears when match ends
      await emitAck(p1, 'room:start', { roomCode: codeA, playerId: 'chat-p1' });
      const roomObj = serverBundle.roomManager.rooms.get(codeA);
      assert.ok(roomObj.chatMessages.length > 0);

      for (const [singer, guesser, title] of [
        ['chat-p1', 'chat-p2', 'Shape of You'],
        ['chat-p2', 'chat-p1', 'Halo'],
      ]) {
        await emitAck(singer === 'chat-p1' ? p1 : p2, 'round:submit_song', {
          roomCode: codeA,
          playerId: singer,
          songTitle: title,
          durationSec: 4.0,
          originalAudio: makeFakeWav(0x11),
          reversedAudio: makeFakeWav(0x22),
        });
        await emitAck(guesser === 'chat-p1' ? p1 : p2, 'round:submit_answer', {
          roomCode: codeA,
          playerId: guesser,
          answer: title,
        });
        await emitAck(p1, 'round:next', { roomCode: codeA, playerId: 'chat-p1' });
      }

      await new Promise((r) => setTimeout(r, 50));
      assert.equal(roomObj.status, 'finished');
      assert.equal(roomObj.chatMessages.length, 0);
      assert.ok(p1Cleared.length >= 1);
      assert.ok(p2Cleared.length >= 1);

      // Start again and test permanent leave clears chat
      await emitAck(p1, 'match:play_again', { roomCode: codeA, playerId: 'chat-p1' });
      const postResetChat = await emitAck(p1, 'chat:send', {
        roomCode: codeA,
        playerId: 'chat-p1',
        text: 'Rematch!',
      });
      assert.equal(postResetChat.ok, true);
      assert.equal(roomObj.chatMessages.length, 1);

      await emitAck(p2, 'room:leave', { roomCode: codeA, playerId: 'chat-p2' });
      assert.equal(roomObj.chatMessages.length, 0);
    } finally {
      p1.close();
      p2.close();
      p3.close();
    }
  });
});
