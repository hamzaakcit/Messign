/**
 * What the password of somebody who joins a shop needs. The same rules as the default policy of the older product
 * (types/auth.ts), which checks a password that is changed later; engage may not import it, so a test compares the two. The
 * page shows them while somebody types (client/src/lib/passwordRules.ts).
 */
const NEEDS = [/[A-Z]/, /[a-z]/, /[0-9]/, /[!@#$%^&*()_+\-=[\]{}|;:,.<>?]/];
export const passwordIsGood = (password: string): boolean => password.length >= 8 && password.length <= 128 && NEEDS.every((r) => r.test(password));
