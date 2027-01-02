/** Longest part of a message the keyword matchers read. The HTTP routes already refuse longer questions. */
export const MATCH_TEXT_MAX = 4000;

/**
 * A user's message, ready for keyword matching: lower case, bounded, and every run of whitespace is one character (a
 * line break stays a line break). The last part matters: patterns such as `\s+.+\s+mean` try every way of splitting a
 * long run of spaces, which holds the server's only thread for seconds.
 */
export function textForMatching(message: string): string {
  return message
    .slice(0, MATCH_TEXT_MAX)
    .replace(/\s+/g, (run) => (run.includes('\n') ? '\n' : ' '))
    .toLowerCase()
    .trim();
}
