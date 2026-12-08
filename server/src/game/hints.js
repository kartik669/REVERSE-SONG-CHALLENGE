const ALNUM_REGEX = /[A-Za-z0-9]/;

/**
 * Splits a song title into structured character slots while preserving word spacing
 * and non-alphanumeric punctuation.
 */
function parseTitleStructure(songTitle) {
  const cleanTitle = String(songTitle || '').trim().replace(/\s+/g, ' ');
  const rawWords = cleanTitle ? cleanTitle.split(' ') : [];

  const positions = [];
  const words = rawWords.map((word, wordIndex) => {
    const chars = Array.from(word).map((ch, charIndex) => {
      const isAlphaNum = ALNUM_REGEX.test(ch);
      if (isAlphaNum) {
        positions.push({ wordIndex, charIndex, char: ch.toUpperCase() });
      }
      return {
        char: ch,
        isAlphaNum,
      };
    });
    return {
      chars,
      alphaNumCount: chars.filter((c) => c.isAlphaNum).length,
    };
  });

  return { cleanTitle, words, positions };
}

/**
 * Formats a masked representation given a set of revealed global alphanumeric indices.
 */
function formatMask(words, revealedCount) {
  let seen = 0;
  const wordTokens = [];
  const wordStrings = [];

  for (const word of words) {
    const slots = [];
    const displayParts = [];

    for (const item of word.chars) {
      if (!item.isAlphaNum) {
        slots.push({ char: item.char, revealed: true, isPunctuation: true });
        displayParts.push(item.char);
        continue;
      }

      const isRevealed = seen < revealedCount;
      seen += 1;
      const shownChar = isRevealed ? item.char.toUpperCase() : '_';
      slots.push({ char: shownChar, revealed: isRevealed, isPunctuation: false });
      displayParts.push(shownChar);
    }

    wordTokens.push(slots);
    wordStrings.push(displayParts.join(' '));
  }

  return {
    maskedText: wordStrings.join('   '),
    wordTokens,
  };
}

/**
 * Generates up to 3 progressive hints from the original song title.
 * Guarantees that the complete song title is NEVER revealed by hints, even for short titles.
 *
 * @param {string} songTitle
 * @returns {{
 *   maxHints: number,
 *   hints: Array<{ level: number, label: string, maskedText: string, wordTokens: Array, revealedCount: number }>
 * }}
 */
export function generateTitleHints(songTitle) {
  const { words, positions } = parseTitleStructure(songTitle);
  const totalAlpha = positions.length;

  if (totalAlpha <= 1) {
    return { maxHints: 0, hints: [] };
  }

  // Always keep at least 1 character hidden (at least 2 when total >= 4).
  const maxSafeTotal = totalAlpha <= 3 ? totalAlpha - 1 : totalAlpha - 2;
  const firstWordAlpha = words[0]?.alphaNumCount ?? 0;

  let targets = [];
  if (words.length >= 2 && firstWordAlpha >= 3 && firstWordAlpha <= maxSafeTotal) {
    // Standard multi-word title: 1st letter -> 1st two letters -> complete 1st word
    targets = [1, 2, firstWordAlpha];
  } else if (words.length >= 2 && firstWordAlpha > 0) {
    // Short first word (1-2 chars) in multi-word title
    const candidates = [
      1,
      Math.min(2, maxSafeTotal),
      firstWordAlpha <= maxSafeTotal ? Math.max(firstWordAlpha, Math.min(3, maxSafeTotal)) : maxSafeTotal,
    ];
    targets = [...new Set(candidates.filter((n) => n >= 1 && n <= maxSafeTotal))];
  } else {
    // Single-word title or very long first word: progressively reveal prefix safely
    const candidates = [1, 2, 3].filter((n) => n <= maxSafeTotal);
    targets = [...new Set(candidates)];
  }

  // Ensure strictly increasing reveal counts and cap at 3 hints
  const uniqueSorted = [];
  for (const count of targets) {
    if (count >= 1 && count <= maxSafeTotal && !uniqueSorted.includes(count)) {
      uniqueSorted.push(count);
    }
  }
  const finalCounts = uniqueSorted.slice(0, 3);

  const hints = finalCounts.map((revealedCount, idx) => {
    const level = idx + 1;
    let label = `Reveal ${revealedCount} letters`;
    if (revealedCount === 1) {
      label = 'Reveal first letter';
    } else if (revealedCount === 2 && (words.length === 1 || firstWordAlpha !== 2)) {
      label = 'Reveal first 2 letters';
    } else if (words.length >= 2 && revealedCount === firstWordAlpha) {
      label = 'Reveal complete first word';
    } else if (revealedCount === 3) {
      label = 'Reveal first 3 letters';
    }

    const { maskedText, wordTokens } = formatMask(words, revealedCount);
    return {
      level,
      label,
      maskedText,
      wordTokens,
      revealedCount,
    };
  });

  return {
    maxHints: hints.length,
    hints,
  };
}
