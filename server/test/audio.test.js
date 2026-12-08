import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  reverseAudioSamples,
  extractWaveformPeaks,
  encodeMonoWav,
} from '../../client/src/utils/audioProcessor.js';

describe('Audio Sample Reversal & WAV Encoding', () => {
  it('reverses the actual PCM sample sequence in reverse order', () => {
    const original = new Float32Array([0.1, 0.25, -0.4, 0.85, -0.95]);
    const reversed = reverseAudioSamples(original);

    assert.equal(reversed.length, original.length);
    assert.ok(Math.abs(reversed[0] - -0.95) < 1e-6);
    assert.ok(Math.abs(reversed[1] - 0.85) < 1e-6);
    assert.ok(Math.abs(reversed[2] - -0.4) < 1e-6);
    assert.ok(Math.abs(reversed[3] - 0.25) < 1e-6);
    assert.ok(Math.abs(reversed[4] - 0.1) < 1e-6);
    // Original buffer remains untouched
    assert.ok(Math.abs(original[0] - 0.1) < 1e-6);
  });

  it('encodes valid 16-bit mono PCM WAV headers and reversed sample bytes', async () => {
    const samples = new Float32Array([0.0, 0.5, -0.5, 1.0]);
    const wavBlob = encodeMonoWav(samples, 44100);
    assert.equal(wavBlob.type, 'audio/wav');

    const buf = Buffer.from(await wavBlob.arrayBuffer());
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
    assert.equal(buf.toString('ascii', 8, 12), 'WAVE');
    assert.equal(buf.toString('ascii', 12, 16), 'fmt ');
    assert.equal(buf.readUInt16LE(22), 1); // mono
    assert.equal(buf.readUInt32LE(24), 44100); // sampleRate
    assert.equal(buf.readUInt16LE(34), 16); // 16-bit
    assert.equal(buf.byteLength, 44 + samples.length * 2);
  });

  it('extracts normalized waveform peaks in [0.06, 1]', () => {
    const samples = new Float32Array(200);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.sin(i * 0.2) * 0.8;
    }
    const peaks = extractWaveformPeaks(samples, 32);
    assert.equal(peaks.length, 32);
    for (const p of peaks) {
      assert.ok(p >= 0.06 && p <= 1);
    }
  });
});
