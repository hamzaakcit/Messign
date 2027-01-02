import type { ShopState } from '@/engage/settingsApi';

/** A shop where everything works, as `GET /engage/settings/state` answers. Every test changes what it is about. */
export const NOW = new Date(2026, 11, 31, 10, 0);
export const at = (day: number, hour: number, minute = 0, month = 11): string => new Date(2026, month, day, hour, minute).toISOString();
export const GOOD: ShopState = {
  sending: 'on', stopped: null, sendMode: 'live', missing: [], waiting: { email: 0, other: 0 }, whatsapp: false,
  sender: { replyTo: 'hello@shop.example', company: { kind: 'company', name: 'Shop Ticaret A.Ş.', number: '0265017991000011', address: null } },
  rules: {
    limit: { capMinor: 150_000, spentMinor: 22_400, currency: 'TRY', reached: false, renewsOn: '2027-01-01' }, price: { unitMinor: 5, currency: 'TRY' },
    quiet: { start: '21:00', end: '09:00', now: false }, often: { max: 3, windowHours: 168 }, timezone: 'Europe/Istanbul',
  },
  connections: {
    website: { state: 'ok', sites: [{ id: 'w1', origin: 'https://www.shop.example', state: 'ok', reason: null, proof: null, lastVisitAt: at(31, 8, 38) }] },
    store: { state: 'ok', reason: null, lastOrderAt: at(31, 8, 28), lastCartAt: at(31, 8, 5) },
    email: {
      state: 'ok', domain: 'mail.shop.example', from: 'hello@mail.shop.example', senderName: 'Shop', reason: null, checkedAt: at(31, 8, 10),
      records: { spf: 'found', dkim: [{ selector: 's1', code: 'found' }], dmarc: 'found' },
    },
    iys: { state: 'ok', lastPullAt: at(31, 9, 55), data: { pullStatus: 'ok', late: 0, atRisk: 0, breached: 0, failed: 0, deadlineMissed: 0 } },
  },
};
type Connections = ShopState['connections'];
export const shop = (over: Partial<Omit<ShopState, 'connections'>> = {}, connections: { [K in keyof Connections]?: Partial<Connections[K]> } = {}): ShopState => ({
  ...GOOD, ...over,
  connections: {
    website: { ...GOOD.connections.website, ...connections.website }, store: { ...GOOD.connections.store, ...connections.store },
    email: { ...GOOD.connections.email, ...connections.email }, iys: { ...GOOD.connections.iys, ...connections.iys },
  },
});
export const site = (over: Partial<Connections['website']['sites'][number]>): Connections['website']['sites'][number] => ({ ...GOOD.connections.website.sites[0]!, ...over });
export const NONE: Connections = {
  website: { state: 'none', sites: [] }, store: { state: 'none', reason: null, lastOrderAt: null, lastCartAt: null },
  email: { state: 'none', domain: null, from: null, senderName: null, reason: 'no_account', checkedAt: null, records: null }, iys: { state: 'none', lastPullAt: null, data: null },
};
export const LOST = { state: 'bad' as const, reason: 'records_missing' as const, records: { spf: 'found', dkim: [{ selector: 's1', code: 'found' }], dmarc: 'dmarc_missing' } };
export const RECORDS_GONE = [{ code: 'readiness_missing', message: 'Readiness items not recorded yet: email_domain_authenticated.', items: ['email_domain_authenticated'] }];
