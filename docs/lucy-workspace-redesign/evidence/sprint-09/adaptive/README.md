# Sprint 09 isolated adaptive workspace study

Open `index.html?lang=en&reset=1` or `?lang=tr&reset=1`. The two task tabs switch between a fictional email and a fictional cart journey. Open a task-specific focused editor, change its one supported field, then Save, Discard or Stay when switching. Refresh demonstrates browser-local recovery. `reset=1` resets the study fixture.

The draft and work buffers use `localStorage` for this prototype only. The navigation labels outside Lucy are inert. No AI, tenant API, channel action, approval, campaign activation or production editor runs. `assets/still-objects.png` is a fictional campaign reference carried from Sprint 07. Font licenses are under `assets/fonts/`.

Run `npm ci` then `CHROMIUM_PATH=/path/to/chromium node qa.cjs`. Captures and `results.json` are in `captures/`. The authoritative scope and limits are in `SPRINT_09_WORKSPACE_ARCHITECTURE.md` and `SPRINT_09_DESIGN_REVIEW.md`.
