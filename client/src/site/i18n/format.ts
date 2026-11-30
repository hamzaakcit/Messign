/**
 * Message formatting. Messages are plain strings with named placeholders in braces: "Stage {number} of {total}".
 *
 * - format() fills placeholders and throws when a value is missing. A message that names a value the caller did not
 *   supply is a bug, and it must fail in development and in tests rather than show "{number}" to a visitor.
 * - Only messages that declare placeholders are passed through format(). A literal brace in a message (for example
 *   "{key} is the journey key") is therefore not affected, because such text is rendered as it is written.
 * - Plural and number formatting use Intl, so each locale follows its own rules (Arabic has six plural categories).
 */

export type FormatValue = string | number;

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_]*)\}/g;

export function placeholdersIn(template: string): string[] {
  return Array.from(template.matchAll(PLACEHOLDER), (match) => match[1]!);
}

export function format(template: string, values: Readonly<Record<string, FormatValue>> = {}): string {
  return template.replace(PLACEHOLDER, (_whole, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(values, name)) {
      throw new Error(`Message placeholder "{${name}}" has no value.`);
    }
    return String(values[name]);
  });
}

/** The CLDR plural category for a count in a language, for example "one", "few" or "other". */
export function pluralCategory(tag: string, count: number): Intl.LDMLPluralRule {
  return new Intl.PluralRules(tag).select(count);
}

/** A count formatted for a language, for example 1 000 in French or 1,000 in English. */
export function formatNumber(tag: string, value: number): string {
  return new Intl.NumberFormat(tag).format(value);
}
