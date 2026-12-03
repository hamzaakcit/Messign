export const CINEMA_MEDIA = '/assets/engage-cinema-v1';

export const CINEMA_CHANNELS = [
  { id: 'email', label: 'email', x: 76, y: 22, mobileX: 79, accent: '#72b5ff', learnHref: '/engage#email' },
  { id: 'whatsapp', label: 'WhatsApp', x: 24, y: 22, mobileX: 21, accent: '#58e8a6', learnHref: '/engage#send-decisions' },
  { id: 'sms', label: 'SMS', x: 79, y: 40, mobileX: 83, accent: '#59e5e6', learnHref: '/infrastructure' },
  { id: 'popup', label: 'popup', x: 21, y: 40, mobileX: 17, accent: '#af97ff', learnHref: '/engage#journeys' },
  { id: 'facebook', label: 'Facebook', x: 79, y: 60, mobileX: 83, accent: '#80abff', learnHref: '/engage#journeys' },
  { id: 'push', label: 'push', x: 21, y: 60, mobileX: 17, accent: '#ffcc86', learnHref: '/engage#consent' },
  { id: 'instagram', label: 'Instagram', x: 76, y: 78, mobileX: 79, accent: '#ff92cf', learnHref: '/engage#journeys' },
  { id: 'voice', label: 'voice', x: 24, y: 78, mobileX: 21, accent: '#67dfd5', learnHref: '/engage#journeys' },
] as const;

type ChannelLabel = (typeof CINEMA_CHANNELS)[number]['label'];
export function cinemaChannelLabel(
  label: ChannelLabel,
  copy: Record<'email' | 'popup' | 'push' | 'voice', string>,
): string {
  switch (label) {
    case 'email':
    case 'popup':
    case 'push':
    case 'voice':
      return copy[label];
    default:
      return label;
  }
}
