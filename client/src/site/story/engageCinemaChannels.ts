export const CINEMA_MEDIA = '/assets/engage-cinema-v1';

export const CINEMA_CHANNELS = [
  { id: 'email', label: 'email', accent: '#72b5ff', dark: '#2860d1', light: '#578bff', learnHref: '/engage#email' },
  { id: 'whatsapp', label: 'WhatsApp', accent: '#58e8a6', dark: '#0b9e64', light: '#1bc787', learnHref: '/engage#send-decisions' },
  { id: 'sms', label: 'SMS', accent: '#59e5e6', dark: '#168765', light: '#28b38c', learnHref: '/infrastructure' },
  { id: 'popup', label: 'popup', accent: '#af97ff', dark: '#6544c9', light: '#8a62e8', learnHref: '/engage#journeys' },
  { id: 'facebook', label: 'Facebook', accent: '#80abff', dark: '#075de6', light: '#368fff', learnHref: '/engage#journeys' },
  { id: 'push', label: 'push', accent: '#ffcc86', dark: '#a34d13', light: '#d38a24', learnHref: '/engage#consent' },
  { id: 'instagram', label: 'Instagram', accent: '#ff92cf', dark: '#9b2dc5', light: '#e73b7c', learnHref: '/engage#journeys' },
  { id: 'voice', label: 'voice', accent: '#67dfd5', dark: '#167675', light: '#299f98', learnHref: '/engage#journeys' },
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
