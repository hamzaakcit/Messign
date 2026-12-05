/**
 * Rewrites Email Studio / agent merge tags into Engage template grammar.
 * Engage allows: {{name}}, {{payload.name}}, {{unsubscribe_url}}, {{sender_name}}.
 */

const CUSTOMER_FIRST = /\{\{\s*customer\.(?:first_)?name\s*\}\}/gi;
const CAMPAIGN_UNSUB = /\{\{\s*campaign\.unsubscribe_url\s*\}\}/gi;
const CAMPAIGN_FIELD = /\{\{\s*campaign\.([A-Za-z_][A-Za-z0-9_]{0,63})\s*\}\}/gi;
const CUSTOMER_FIELD = /\{\{\s*customer\.([A-Za-z_][A-Za-z0-9_]{0,63})\s*\}\}/gi;

/**
 * Maps Studio/agent placeholders onto Engage-valid variables so template save does not reject HTML.
 */
export function rewriteEngageMergeTags(source: string): string {
  return source
    .replace(CAMPAIGN_UNSUB, '{{unsubscribe_url}}')
    .replace(CUSTOMER_FIRST, '{{name}}')
    .replace(CUSTOMER_FIELD, '{{name}}')
    .replace(CAMPAIGN_FIELD, '{{payload.$1}}');
}
