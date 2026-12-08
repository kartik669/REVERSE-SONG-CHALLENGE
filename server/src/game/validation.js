/**
 * Strips common parenthetical metadata tags like "(feat. Artist)" or "(Remix)"
 * only when stripping leaves a non-empty core title.
 */
function stripOptionalMetadataTags(title) {
  const stripped = String(title || '')
    .replace(/\((?:feat\.?|ft\.?|featuring|with|remix|acoustic|live|radio edit|official[^)]*)\b[^)]*\)/gi, '')
    .replace(/\[(?:feat\.?|ft\.?|featuring|with|remix|acoustic|live|radio edit|official[^\]]*)\b[^\]]*\]/gi, '')
    .trim();
  return stripped || String(title || '');
}

/**
 * Normalizes a song title for forgiving formatting comparison while keeping
 * actual words distinct.
 *
 * @param {string} raw
 * @returns {string}
 */
export function normalizeSongTitle(raw) {
  return String(raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[\u2018\u2019\u2032'`]/g, '')
    .replace(/[-–—_/]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Validates a guessed song title against the stored original title on the server.
 *
 * @param {string} submittedGuess
 * @param {string} originalTitle
 * @returns {boolean}
 */
export function isAnswerCorrect(submittedGuess, originalTitle) {
  const normGuess = normalizeSongTitle(submittedGuess);
  const normOriginal = normalizeSongTitle(originalTitle);

  if (!normGuess || !normOriginal) {
    return false;
  }

  if (normGuess === normOriginal) {
    return true;
  }

  const strippedOriginal = normalizeSongTitle(stripOptionalMetadataTags(originalTitle));
  const strippedGuess = normalizeSongTitle(stripOptionalMetadataTags(submittedGuess));

  if (strippedOriginal && normGuess === strippedOriginal) {
    return true;
  }

  if (strippedGuess && strippedOriginal && strippedGuess === strippedOriginal) {
    return true;
  }

  return false;
}
