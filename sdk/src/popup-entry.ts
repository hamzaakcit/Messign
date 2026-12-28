import { initPopups, previewPopup, refreshPopups } from './popup.js';

/**
 * Lazy-loaded chunk entry point (Phase 8C bundle-size measurement: the popup renderer added ~15.7KB raw
 * / ~4.5KB gzip to the main runtime when it was bundled in directly — see the completion report — so it
 * ships as a second file, fetched only once a page actually calls `Messign('popups')`. A tenant who never
 * uses pop-ups downloads none of this. `runtime.ts` injects this file's `<script>` tag itself (mirroring
 * `loader.js`'s own technique for the main runtime) and calls back into it through this one global.
 * `preview` (added for the admin preview-on-site feature) shares this same chunk rather than a second
 * one — it is the same renderer, just a different, much smaller host.
 *
 * Just after a deploy, the runtime of the release before can load this file (`POPUP_CHUNK_CURRENT` in runtime.ts). Add to the
 * global and to `PopupHost`; do not rename or require anything new without a default.
 */
declare global {
  interface Window {
    __messignPopupsV1?: { init: typeof initPopups; refresh: typeof refreshPopups; preview: typeof previewPopup };
  }
}

window.__messignPopupsV1 = { init: initPopups, refresh: refreshPopups, preview: previewPopup };
