/** What a password needs, in the words somebody reads while choosing one. The server checks it again (server/src/services/passwordService.ts). */
export const PASSWORD_RULES: ReadonlyArray<{ label: string; short: string; test: (password: string) => boolean }> = [
  { label: 'At least 8 characters', short: '8 characters', test: (p) => p.length >= 8 },
  { label: 'One uppercase letter (A-Z)', short: 'A capital letter', test: (p) => /[A-Z]/.test(p) },
  { label: 'One lowercase letter (a-z)', short: 'A small letter', test: (p) => /[a-z]/.test(p) },
  { label: 'One number (0-9)', short: 'A number', test: (p) => /[0-9]/.test(p) },
  { label: 'One special character (!@#$%^&*)', short: 'A sign like ! or ?', test: (p) => /[!@#$%^&*()_+\-=[\]{}|;:,.<>?]/.test(p) },
];
