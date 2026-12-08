import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateTitleHints } from '../src/game/hints.js';
import { isAnswerCorrect, normalizeSongTitle } from '../src/game/validation.js';
import { calculateRoundOutcome, getLiveScoreWithPendingHints } from '../src/game/scoring.js';

describe('Hint Generation System', () => {
  it('generates progressive hints matching Shape of You example', () => {
    const plan = generateTitleHints('SHAPE OF YOU');
    assert.equal(plan.maxHints, 3);
    assert.equal(plan.hints[0].maskedText, 'S _ _ _ _   _ _   _ _ _');
    assert.equal(plan.hints[1].maskedText, 'S H _ _ _   _ _   _ _ _');
    assert.equal(plan.hints[2].maskedText, 'S H A P E   _ _   _ _ _');
  });

  it('never reveals the complete song title for short single-word or two-word titles', () => {
    for (const title of ['A', 'UP', 'BAD', 'LOVE', 'HELLO', 'I DO', 'MY WAY']) {
      const plan = generateTitleHints(title);
      const totalAlnum = title.replace(/[^A-Za-z0-9]/g, '').length;
      for (const hint of plan.hints) {
        assert.ok(
          hint.revealedCount < totalAlnum,
          `Hint ${hint.level} for "${title}" revealed ${hint.revealedCount}/${totalAlnum}`
        );
        assert.notEqual(
          hint.maskedText.replace(/\s+/g, ''),
          title.replace(/\s+/g, '').toUpperCase()
        );
      }
    }
  });
});

describe('Answer Validation System', () => {
  it('accepts case, whitespace, punctuation, and formatting variants', () => {
    assert.equal(isAnswerCorrect('shape of you', 'Shape of You'), true);
    assert.equal(isAnswerCorrect('  SHAPE   OF   YOU! ', 'Shape of You'), true);
    assert.equal(isAnswerCorrect('Dont Stop Believin', "Don't Stop Believin'"), true);
    assert.equal(isAnswerCorrect('Rock and Roll', 'Rock & Roll'), true);
    assert.equal(isAnswerCorrect('Senorita', 'Señorita'), true);
    assert.equal(isAnswerCorrect('Anti Hero', 'Anti-Hero'), true);
    assert.equal(isAnswerCorrect('Uptown Funk', 'Uptown Funk (feat. Bruno Mars)'), true);
  });

  it('rejects empty or completely different song titles', () => {
    assert.equal(isAnswerCorrect('', 'Shape of You'), false);
    assert.equal(isAnswerCorrect('   ', 'Shape of You'), false);
    assert.equal(isAnswerCorrect('Shape of Me', 'Shape of You'), false);
    assert.equal(isAnswerCorrect('Help', 'Hello'), false);
    assert.equal(normalizeSongTitle('Hello!'), 'hello');
  });
});

describe('Scoring System', () => {
  it('matches Section 14 example: 2 hints + correct guess from 0 pts = +10', () => {
    assert.equal(getLiveScoreWithPendingHints(0, 2), 0);
    const out = calculateRoundOutcome({
      singerPreRoundScore: 0,
      guesserPreRoundScore: 0,
      isCorrect: true,
      hintsUsed: 2,
    });
    assert.equal(out.singerPointsEarned, 10);
    assert.equal(out.guesserBasePoints, 20);
    assert.equal(out.hintDeduction, 10);
    assert.equal(out.guesserNetChange, 10);
    assert.equal(out.guesserNewTotal, 10);
    assert.equal(out.singerNewTotal, 10);
  });

  it('never drops score below zero on wrong guess with hints', () => {
    const out = calculateRoundOutcome({
      singerPreRoundScore: 10,
      guesserPreRoundScore: 0,
      isCorrect: false,
      hintsUsed: 3,
    });
    assert.equal(out.guesserBasePoints, 0);
    assert.equal(out.guesserNewTotal, 0);
    assert.equal(out.singerNewTotal, 20);
  });

  it('deducts hints from existing score on wrong guess without deducting extra for wrong guess', () => {
    assert.equal(getLiveScoreWithPendingHints(30, 1), 25);
    const out = calculateRoundOutcome({
      singerPreRoundScore: 20,
      guesserPreRoundScore: 30,
      isCorrect: false,
      hintsUsed: 1,
    });
    assert.equal(out.guesserNewTotal, 25);
    assert.equal(out.guesserNetChange, -5);
  });
});
