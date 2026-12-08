import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_AUDIO_ROOT =
  process.env.VERCEL || process.env.VERCEL_ENV
    ? path.join(os.tmpdir(), 'reverse-song-challenge-audio')
    : path.resolve(__dirname, '../../tmp_audio');

export const AUDIO_LIMITS = Object.freeze({
  MAX_FILE_BYTES: 6 * 1024 * 1024, // 6 MB max per recording (15s mono WAV ~1.4MB)
  MIN_FILE_BYTES: 1024,            // Reject empty/corrupt recordings
  MAX_DURATION_SEC: 16.5,          // 15s cap + slight encoder margin
  MIN_DURATION_SEC: 0.5,
});

/**
 * Manages temporary room-based recording storage on disk and enforces automatic cleanup
 * after replay, round transitions, match completion, player departure, room inactivity,
 * and server startup/shutdown. Never caches audio buffers in memory.
 */
export class AudioStore {
  constructor(baseDir = DEFAULT_AUDIO_ROOT) {
    this.baseDir = baseDir;
    this.index = new Map(); // key: `${roomCode}:${roundNumber}:${kind}` -> { filePath, mimeType, sizeBytes }
  }

  async init() {
    this.index.clear();
    await fs.rm(this.baseDir, { recursive: true, force: true });
    await fs.mkdir(this.baseDir, { recursive: true });
  }

  _key(roomCode, roundNumber, kind) {
    return `${roomCode}:${roundNumber}:${kind}`;
  }

  _extFromMime(mimeType) {
    const clean = String(mimeType || '').toLowerCase();
    if (clean.includes('wav')) return 'wav';
    if (clean.includes('webm')) return 'webm';
    if (clean.includes('ogg')) return 'ogg';
    if (clean.includes('mp4') || clean.includes('m4a')) return 'm4a';
    return 'bin';
  }

  async saveRoundAudio(roomCode, roundNumber, kind, buffer, mimeType = 'audio/wav') {
    if (!Buffer.isBuffer(buffer) || buffer.byteLength < AUDIO_LIMITS.MIN_FILE_BYTES) {
      throw new Error('Recording is empty or too short.');
    }
    if (buffer.byteLength > AUDIO_LIMITS.MAX_FILE_BYTES) {
      throw new Error('Recording exceeds maximum allowed file size.');
    }

    const roundDir = path.join(this.baseDir, roomCode, `round-${roundNumber}`);
    await fs.mkdir(roundDir, { recursive: true });

    const ext = this._extFromMime(mimeType);
    const filePath = path.join(roundDir, `${kind}.${ext}`);
    await fs.writeFile(filePath, buffer);

    const record = {
      filePath,
      mimeType,
      sizeBytes: buffer.byteLength,
    };
    this.index.set(this._key(roomCode, roundNumber, kind), record);
    return record;
  }

  getRoundAudioMeta(roomCode, roundNumber, kind) {
    return this.index.get(this._key(roomCode, roundNumber, kind)) || null;
  }

  async readRoundAudio(roomCode, roundNumber, kind) {
    const meta = this.getRoundAudioMeta(roomCode, roundNumber, kind);
    if (!meta) return null;
    try {
      const data = await fs.readFile(meta.filePath);
      return { data, mimeType: meta.mimeType };
    } catch {
      return null;
    }
  }

  hasRoundAudio(roomCode, roundNumber) {
    return (
      this.index.has(this._key(roomCode, roundNumber, 'original')) ||
      this.index.has(this._key(roomCode, roundNumber, 'reversed'))
    );
  }

  hasRoomAudio(roomCode) {
    const prefix = `${roomCode}:`;
    for (const key of this.index.keys()) {
      if (key.startsWith(prefix)) return true;
    }
    return false;
  }

  async deleteRoundAudio(roomCode, roundNumber) {
    for (const kind of ['original', 'reversed']) {
      this.index.delete(this._key(roomCode, roundNumber, kind));
    }
    const roundDir = path.join(this.baseDir, roomCode, `round-${roundNumber}`);
    await fs.rm(roundDir, { recursive: true, force: true });

    // Remove parent room folder if empty
    const roomDir = path.join(this.baseDir, roomCode);
    try {
      const remaining = await fs.readdir(roomDir);
      if (remaining.length === 0) {
        await fs.rm(roomDir, { recursive: true, force: true });
      }
    } catch {
      // Room dir already gone
    }
  }

  async deleteRoomAudio(roomCode) {
    const prefix = `${roomCode}:`;
    for (const key of Array.from(this.index.keys())) {
      if (key.startsWith(prefix)) {
        this.index.delete(key);
      }
    }
    const roomDir = path.join(this.baseDir, roomCode);
    await fs.rm(roomDir, { recursive: true, force: true });
  }

  async deleteAllAudio() {
    this.index.clear();
    await fs.rm(this.baseDir, { recursive: true, force: true });
    await fs.mkdir(this.baseDir, { recursive: true });
  }
}
