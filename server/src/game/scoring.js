export const SCORING = Object.freeze({
  CORRECT_GUESS_POINTS: 20,
  WRONG_GUESS_POINTS: 0,
  HINT_COST: 5,
  SINGER_SUBMISSION_POINTS: 10,
  MAX_HINTS_PER_ROUND: 3,
});

/**
 * Computes displayed score mid-round after hint deductions without ever dropping below 0.
 */
export function getLiveScoreWithPendingHints(preRoundScore, hintsUsed) {
  const deduction = Math.max(0, hintsUsed) * SCORING.HINT_COST;
  return Math.max(0, preRoundScore - deduction);
}

/**
 * Computes exact round points and new total scores for singer and guesser.
 *
 * Rules:
 * - Correct guess: +20 before hint deductions.
 * - Incorrect guess: 0 points (never deduct for wrong answer; only hints deduct).
 * - Each hint used: -5 points.
 * - Successful singing submission: +10 points.
 * - Total score never becomes negative.
 */
export function calculateRoundOutcome({
  singerPreRoundScore,
  guesserPreRoundScore,
  isCorrect,
  hintsUsed,
}) {
  const hintDeduction = Math.max(0, hintsUsed) * SCORING.HINT_COST;
  const guesserBasePoints = isCorrect ? SCORING.CORRECT_GUESS_POINTS : SCORING.WRONG_GUESS_POINTS;
  const guesserRawDelta = guesserBasePoints - hintDeduction;
  const guesserNewTotal = Math.max(0, guesserPreRoundScore + guesserRawDelta);
  const guesserNetChange = guesserNewTotal - guesserPreRoundScore;

  const singerPointsEarned = SCORING.SINGER_SUBMISSION_POINTS;
  const singerNewTotal = Math.max(0, singerPreRoundScore + singerPointsEarned);

  return {
    hintDeduction,
    guesserBasePoints,
    guesserRawDelta,
    guesserNetChange,
    guesserNewTotal,
    singerPointsEarned,
    singerNewTotal,
  };
}
