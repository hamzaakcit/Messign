export type InstagramPublishMode = 'mock' | 'live';

/**
 * A legacy adapter may call its network only when `SEND_MODE` is exactly `live`.
 * Unset, off, sandbox, and any other value stay on the mock path.
 */
export function legacyNetworkSendAllowed(
  sendMode: string | undefined = process.env.SEND_MODE,
): boolean {
  return sendMode === 'live';
}

/**
 * Graph runs only when `SEND_MODE` is exactly `live`.
 * Unset, off, sandbox, and any other value stay on the mock permalink.
 */
export function instagramPublishMode(
  sendMode: string | undefined = process.env.SEND_MODE,
): InstagramPublishMode {
  return legacyNetworkSendAllowed(sendMode) ? 'live' : 'mock';
}
