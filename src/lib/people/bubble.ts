/** Speech bubble text rules, kept pure for tests. */

/** Longest text a bubble shows; longer messages end with an ellipsis. */
export const BUBBLE_MAX = 140;

/** Collapses whitespace and shortens long messages for a bubble. */
export function cleanForBubble(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= BUBBLE_MAX) return flat;
  // Cut at a word boundary when there is one close to the limit.
  const cut = flat.slice(0, BUBBLE_MAX - 1);
  const space = cut.lastIndexOf(" ");
  return `${space > BUBBLE_MAX * 0.7 ? cut.slice(0, space) : cut}…`;
}

/** Seconds a bubble stays up: enough time to read it, within limits. */
export function bubbleLife(text: string): number {
  return Math.min(14, Math.max(4.5, 2.5 + text.length * 0.07));
}
