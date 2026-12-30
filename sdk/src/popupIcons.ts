/**
 * The built-in icons of pop-ups (PX-16, ADR-061): drawn for Messign, one line each on a 24 by 24 grid. A design names an
 * icon and never brings a drawing of its own, so there is no SVG upload to make safe. Names are never renamed or removed,
 * because published designs use them. Kept in step with `POPUP_ICON_NAMES` in the server's popupSchema.ts by a test.
 */
export const POPUP_ICONS: Record<string, string> = {
  check: 'M4 12.5l5 5L20 6.5',
  star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z',
  heart: 'M12 20.5S3 15 3 8.8A4.8 4.8 0 0112 6.6a4.8 4.8 0 019 2.2c0 6.2-9 11.7-9 11.7z',
  gift: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7S7.5 7 7.5 4.5 12 4 12 7s4.5 0 4.5-2.5S12 4 12 7',
  tag: 'M3 4h8.5L21 13.5 13.5 21 3 11.5zM7.5 8.5h.01',
  percent: 'M19 5L5 19M4.5 7a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0M14.5 17a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0',
  truck: 'M2 6h12v11H2zM14 10h4l4 4v3h-8M5 18.5a2 2 0 104 0 2 2 0 10-4 0M15.5 18.5a2 2 0 104 0 2 2 0 10-4 0',
  return: 'M9 5L4 10l5 5M4 10h10a5 5 0 010 10H9',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5',
  lock: 'M5 11h14v10H5zM8 11V7.5a4 4 0 018 0V11M12 15v2',
  card: 'M2.5 5h19v14h-19zM2.5 10h19M6 15h4',
  bag: 'M5 8h14l1 13H4zM8.5 11V7a3.5 3.5 0 017 0v4',
  clock: 'M3 12a9 9 0 1018 0 9 9 0 10-18 0M12 7v5l3.5 2',
  bell: 'M6 16V10a6 6 0 0112 0v6l2 2H4zM10 21h4',
  mail: 'M3 5h18v14H3zM3 6.5l9 7 9-7',
  phone: 'M7 2.5h10v19H7zM11 18.5h2',
  book: 'M12 6C9 4 6 4 3 4.5v14c3-.5 6-.5 9 1.5 3-2 6-2 9-1.5v-14C18 4 15 4 12 6zM12 6v14',
  flower: 'M9.5 9a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0M12 6.5a2.5 2.5 0 10-3.5 2 2.5 2.5 0 102 4 2.5 2.5 0 103 0 2.5 2.5 0 102-4 2.5 2.5 0 10-3.5-2M12 14v7M12 19c2 0 4-1 4.5-3',
};
