/**
 * Real microphone recording & Web Audio API sample-level audio reversal utilities.
 */

export function getSupportedAudioMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export async function requestMicrophoneStream(preferredDeviceId = '') {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    const secureHint = window.isSecureContext
      ? 'Your browser does not support microphone capture.'
      : 'Microphone access requires HTTPS or localhost.';
    throw new Error(secureHint);
  }

  const audioConstraints = preferredDeviceId
    ? {
        deviceId: { exact: preferredDeviceId },
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      }
    : {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };

  return navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
}

export function downmixToMono(audioBuffer) {
  const { numberOfChannels, length } = audioBuffer;
  if (numberOfChannels === 1) {
    return new Float32Array(audioBuffer.getChannelData(0));
  }
  const mono = new Float32Array(length);
  for (let ch = 0; ch < numberOfChannels; ch++) {
    const channelData = audioBuffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      mono[i] += channelData[i] / numberOfChannels;
    }
  }
  return mono;
}

/**
 * Reverses the actual PCM audio sample sequence so singing plays genuinely backward.
 */
export function reverseAudioSamples(samples) {
  const len = samples.length;
  const reversed = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    reversed[i] = samples[len - 1 - i];
  }
  return reversed;
}

/**
 * Extracts normalized waveform bar amplitudes in [0.06, 1.0] for UI rendering.
 */
export function extractWaveformPeaks(samples, barCount = 72) {
  const length = samples.length;
  if (length === 0) return Array(barCount).fill(0.08);
  const blockSize = Math.max(1, Math.floor(length / barCount));
  const peaks = [];

  for (let b = 0; b < barCount; b++) {
    const start = b * blockSize;
    const end = Math.min(length, start + blockSize);
    let maxVal = 0;
    for (let i = start; i < end; i++) {
      const abs = Math.abs(samples[i]);
      if (abs > maxVal) maxVal = abs;
    }
    peaks.push(Number(Math.max(0.06, Math.min(1, maxVal)).toFixed(3)));
  }

  // Normalize relative to recording max if quiet, without blowing up pure noise
  const globalMax = Math.max(...peaks);
  if (globalMax > 0.08 && globalMax < 0.7) {
    const scale = 0.88 / globalMax;
    return peaks.map((p) => Number(Math.max(0.06, Math.min(1, p * scale)).toFixed(3)));
  }
  return peaks;
}

/**
 * Encodes mono Float32 PCM samples into a universal 16-bit PCM WAV Blob.
 */
export function encodeMonoWav(samples, sampleRate) {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  function writeAscii(offset, str) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);          // Subchunk1Size (PCM)
  view.setUint16(20, 1, true);           // AudioFormat (1 = PCM)
  view.setUint16(22, 1, true);           // NumChannels (1 = Mono)
  view.setUint32(24, sampleRate, true);  // SampleRate
  view.setUint32(28, sampleRate * 2, true); // ByteRate
  view.setUint16(32, 2, true);           // BlockAlign
  view.setUint16(34, 16, true);          // BitsPerSample
  writeAscii(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Decodes a recorded microphone Blob via Web Audio API, reverses its actual sample sequence,
 * and returns both the preserved original WAV and genuinely reversed WAV blobs plus waveforms.
 */
export async function processAndReverseRecording(recordedBlob) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }

  const audioCtx = new AudioCtx();
  try {
    const arrayBuffer = await recordedBlob.arrayBuffer();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

    const monoOriginal = downmixToMono(audioBuffer);
    const monoReversed = reverseAudioSamples(monoOriginal);

    const originalWav = encodeMonoWav(monoOriginal, audioBuffer.sampleRate);
    const reversedWav = encodeMonoWav(monoReversed, audioBuffer.sampleRate);

    return {
      durationSec: audioBuffer.duration,
      sampleRate: audioBuffer.sampleRate,
      originalBlob: originalWav,
      reversedBlob: reversedWav,
      originalWaveform: extractWaveformPeaks(monoOriginal, 72),
      reversedWaveform: extractWaveformPeaks(monoReversed, 72),
    };
  } finally {
    await audioCtx.close().catch(() => {});
  }
}
