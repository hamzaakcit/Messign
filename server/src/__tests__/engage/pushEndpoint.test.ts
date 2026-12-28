import { describe, expect, it } from 'vitest';
import { isAllowedPushEndpoint } from '../../engage/website/push.js';

describe('isAllowedPushEndpoint', () => {
  it('accepts the push services browsers use', () => {
    for (const url of [
      'https://fcm.googleapis.com/fcm/send/abc', 'https://fcm.googleapis.com/wp/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://web.push.apple.com/abc', 'https://wns2-par02p.notify.windows.com/w/?token=abc',
    ]) expect(isAllowedPushEndpoint(url), url).toBe(true);
  });

  it('refuses every other place, so the server never sends a request there', () => {
    for (const url of [
      'https://storage.googleapis.com/bucket/x', 'https://googleapis.com/', 'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/fcm.googleapis.com',
      'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://user:pw@fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://notpush.apple.com/x', '', null,
    ]) expect(isAllowedPushEndpoint(url), String(url)).toBe(false);
  });
});
