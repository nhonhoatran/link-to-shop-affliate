export type MeasureText = (text: string) => number;

const ELLIPSIS = '…';

/** Longest prefix of `text` (plus an ellipsis) that fits `maxWidth`. */
const truncateToWidth = (text: string, maxWidth: number, measure: MeasureText): string => {
  let result = text.trimEnd();
  while (result.length > 0 && measure(result + ELLIPSIS) > maxWidth) result = result.slice(0, -1).trimEnd();
  return result + ELLIPSIS;
};

/** Greedy wrap without a line limit; a word wider than the line is cut into pieces. */
const wrapAll = (text: string, maxWidth: number, measure: MeasureText): string[] => {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  while (words.length > 0) {
    const word = words[0]!;
    const candidate = current ? `${current} ${word}` : word;
    if (measure(candidate) <= maxWidth) {
      current = candidate;
      words.shift();
    } else if (current) {
      lines.push(current);
      current = '';
    } else {
      let cut = word;
      while (cut.length > 1 && measure(cut) > maxWidth) cut = cut.slice(0, -1);
      lines.push(cut);
      const remainder = word.slice(cut.length);
      if (remainder) words[0] = remainder;
      else words.shift();
    }
  }
  if (current) lines.push(current);
  return lines;
};

/**
 * Word wrap into at most `maxLines` lines; text that does not fit ends the last line with an ellipsis.
 * Newlines count as spaces.
 */
export const wrapPosterText = (text: string, maxWidth: number, maxLines: number, measure: MeasureText): string[] => {
  const lines = wrapAll(text, maxWidth, measure);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines - 1);
  kept.push(truncateToWidth(lines.slice(maxLines - 1).join(' '), maxWidth, measure));
  return kept;
};

/** Single line that ends with an ellipsis when it is too wide. */
export const fitPosterLine = (text: string, maxWidth: number, measure: MeasureText): string =>
  measure(text) <= maxWidth ? text : truncateToWidth(text, maxWidth, measure);
