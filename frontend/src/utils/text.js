/**
 * Text and typography utilities for NEXUS
 */

/**
 * Prevents orphan/widow words at the end of a title or heading by replacing
 * the space before the last word with a non-breaking space (\u00A0).
 * If the second-to-last word is also short (<= 4 chars, e.g., "CNC", "Pro", "Mini", "Plus"),
 * it binds the last two words together to avoid tiny trailing fragments on wrap.
 *
 * @param {string} text
 * @returns {string}
 */
export function preventWidow(text) {
  if (text === null) return null;
  if (text === undefined) return undefined;
  if (typeof text !== 'string') return text;
  const trimmed = text.trim();
  const words = trimmed.split(/\s+/);
  if (words.length <= 1) return trimmed;

  // If the 2nd-to-last word is short (<= 4 chars, e.g. "CNC Nhôm" or "Q1 Pro"), bind them together
  if (words.length >= 3 && words[words.length - 2].length <= 4) {
    const head = words.slice(0, words.length - 2).join(' ');
    const tail = words.slice(words.length - 2).join('\u00A0');
    return `${head} ${tail}`;
  }

  const lastSpaceIndex = trimmed.lastIndexOf(' ');
  if (lastSpaceIndex === -1) return trimmed;
  return trimmed.substring(0, lastSpaceIndex) + '\u00A0' + trimmed.substring(lastSpaceIndex + 1);
}
