import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Settings,
  Volume2,
  Sparkles,
  Mic,
  Trash2,
  Check,
  UserCheck,
} from 'lucide-react';
import { getSettings, saveSettings } from '../utils/storage.js';
import { requestMicrophoneStream } from '../utils/audioProcessor.js';

export default function SettingsScreen({
  playerName,
  onChangeName,
  onResetStats,
  onSwitchPlayer,
  onBack,
}) {
  const [nameInput, setNameInput] = useState(playerName);
  const [nameSaved, setNameSaved] = useState(false);
  const [settings, setSettings] = useState(() => getSettings());
  const [mics, setMics] = useState([]);
  const [testingMic, setTestingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micTestError, setMicTestError] = useState('');

  const testCleanupRef = useRef(null);

  useEffect(() => {
    async function loadDevices() {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        setMics(list.filter((d) => d.kind === 'audioinput'));
      } catch {
        // Ignore
      }
    }
    loadDevices();

    return () => {
      if (testCleanupRef.current) testCleanupRef.current();
    };
  }, []);

  const handleSaveName = (e) => {
    e.preventDefault();
    const clean = nameInput.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    onChangeName(clean);
    setNameSaved(true);
    setTimeout(() => setNameSaved(false), 1800);
  };

  const toggleSetting = (key) => {
    const updated = saveSettings({ [key]: !settings[key] });
    setSettings(updated);
  };

  const handleSelectMic = (deviceId) => {
    const updated = saveSettings({ preferredMicId: deviceId });
    setSettings(updated);
  };

  const handleToggleMicTest = async () => {
    if (testingMic) {
      if (testCleanupRef.current) testCleanupRef.current();
      return;
    }

    setMicTestError('');
    try {
      const stream = await requestMicrophoneStream(settings.preferredMicId);
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      let raf = null;

      // Refresh mic device labels now that permission was granted
      if (navigator.mediaDevices?.enumerateDevices) {
        const list = await navigator.mediaDevices.enumerateDevices();
        setMics(list.filter((d) => d.kind === 'audioinput'));
      }

      const loop = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);

      testCleanupRef.current = () => {
        if (raf) cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        ctx.close().catch(() => {});
        setTestingMic(false);
        setMicLevel(0);
        testCleanupRef.current = null;
      };
      setTestingMic(true);
    } catch (err) {
      setMicTestError(err.message || 'Microphone permission denied.');
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300 hover:text-white cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>

      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pink-500/20 text-pink-300 border border-pink-400/30">
            <Settings className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-extrabold text-white">Settings</h2>
            <p className="text-sm text-slate-400">Player profile, microphone &amp; game preferences</p>
          </div>
        </div>

        {/* Player Name */}
        <form onSubmit={handleSaveName} className="rounded-2xl border border-white/10 bg-slate-900/65 p-4 space-y-3">
          <label htmlFor="settings-name" className="block text-xs font-bold uppercase tracking-wider text-slate-300">
            Player Name
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="settings-name"
              type="text"
              maxLength={24}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="flex-1 rounded-xl border border-white/15 bg-slate-950/80 px-4 py-2.5 text-white focus:border-purple-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!nameInput.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-purple-500 transition cursor-pointer disabled:opacity-50"
            >
              {nameSaved ? (
                <>
                  <Check className="h-4 w-4" />
                  Saved!
                </>
              ) : (
                'Save Name'
              )}
            </button>
          </div>
        </form>

        {/* Toggles */}
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/65 p-4">
            <div className="flex items-center gap-3">
              <Volume2 className="h-5 w-5 text-purple-300" />
              <div>
                <div className="font-semibold text-white text-sm">Sound Effects</div>
                <div className="text-xs text-slate-400">Win fanfares, hint chimes &amp; recording cues</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggleSetting('sfxEnabled')}
              className={`rounded-xl px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                settings.sfxEnabled
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                  : 'bg-slate-800 text-slate-400 border border-white/10'
              }`}
            >
              {settings.sfxEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/65 p-4">
            <div className="flex items-center gap-3">
              <Sparkles className="h-5 w-5 text-pink-300" />
              <div>
                <div className="font-semibold text-white text-sm">Celebration Animations</div>
                <div className="text-xs text-slate-400">Confetti, stars &amp; victory motion effects</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggleSetting('animationsEnabled')}
              className={`rounded-xl px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                settings.animationsEnabled
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                  : 'bg-slate-800 text-slate-400 border border-white/10'
              }`}
            >
              {settings.animationsEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Microphone Selector & Live Test */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/65 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Mic className="h-4 w-4 text-blue-300" />
              Microphone Input &amp; Test
            </div>
            <button
              type="button"
              onClick={handleToggleMicTest}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                testingMic
                  ? 'bg-rose-500/20 text-rose-200 border border-rose-400/35'
                  : 'bg-blue-500/20 text-blue-200 border border-blue-400/35'
              }`}
            >
              {testingMic ? 'Stop Test' : 'Test Microphone'}
            </button>
          </div>

          {mics.length > 0 && (
            <select
              value={settings.preferredMicId}
              onChange={(e) => handleSelectMic(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-950/85 px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="">Default System Microphone</option>
              {mics.map((m, idx) => (
                <option key={m.deviceId || idx} value={m.deviceId}>
                  {m.label || `Microphone ${idx + 1}`}
                </option>
              ))}
            </select>
          )}

          {testingMic && (
            <div className="space-y-1.5">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-950">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 via-blue-400 to-pink-500 transition-all duration-75"
                  style={{ width: `${micLevel}%` }}
                />
              </div>
              <div className="text-xs text-slate-400">Input level: {micLevel}%</div>
            </div>
          )}

          {micTestError && <p className="text-xs text-rose-300">{micTestError}</p>}
        </div>

        {/* Profile Reset Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onResetStats}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Reset Career Points
          </button>

          <button
            type="button"
            onClick={onSwitchPlayer}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
          >
            <UserCheck className="h-3.5 w-3.5" />
            Switch Player Name
          </button>
        </div>
      </div>
    </div>
  );
}
