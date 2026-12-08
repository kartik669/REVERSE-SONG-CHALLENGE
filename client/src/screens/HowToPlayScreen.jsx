import { ArrowLeft, BookOpen, CheckCircle2 } from 'lucide-react';

const STEPS = [
  'Enter your name to get started — no password or registration needed.',
  'Create a multiplayer room or join one using the 6-character room code.',
  'One player sings a part of any song into their microphone (up to 15 seconds).',
  'The game automatically reverses the actual audio sample sequence.',
  'The other player listens to the reversed singing and tries to guess the original song.',
  'Use hints to reveal parts of the actual song title — every hint costs 5 points.',
  'Correct song guesses earn 20 points (minus any hint deductions).',
  'Singers earn 10 points for completing a valid singing challenge.',
  'Listen to the original un-reversed performance after each round!',
  'Players switch turns every round. Highest score after the match wins!',
];

export default function HowToPlayScreen({ onBack }) {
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
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-500/20 text-purple-300 border border-purple-400/30">
            <BookOpen className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-extrabold text-white">How to Play</h2>
            <p className="text-sm text-slate-400">Simple rules for Reverse Song Challenge</p>
          </div>
        </div>

        <ol className="space-y-3">
          {STEPS.map((text, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-slate-900/65 p-3.5"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-purple-600 to-pink-600 text-xs font-extrabold text-white">
                {idx + 1}
              </span>
              <span className="text-sm sm:text-base text-slate-200 leading-relaxed">{text}</span>
            </li>
          ))}
        </ol>

        <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            Scoring Cheat Sheet
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-xl bg-slate-950/60 p-2.5 text-center">
              <div className="font-bold text-emerald-300 text-base">+20</div>
              <div className="text-slate-400">Correct Guess</div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-2.5 text-center">
              <div className="font-bold text-slate-300 text-base">0</div>
              <div className="text-slate-400">Wrong Guess</div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-2.5 text-center">
              <div className="font-bold text-rose-300 text-base">-5</div>
              <div className="text-slate-400">Per Hint</div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-2.5 text-center">
              <div className="font-bold text-purple-300 text-base">+10</div>
              <div className="text-slate-400">Valid Sing</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
