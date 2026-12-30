# ADR-061: New pop-up components, picture tools, and a picture, video or GIF behind the pop-up

Date: 2026-12-30 · Status: proposed (PX-16) · Builds on ADR-027 (closed design format), ADR-028, ADR-029, ADR-039 (one look for editor and website) and ADR-060

## Problem

A pop-up could show text, one picture, a coupon and a form. A shop could not show several books or bouquets, a customer's words, or how many steps are left. A picture could not be cut to what matters. The background was a color.

## Decision

### Components
1. **Five new components in the same closed format:** picture carousel, customer rating, icon, step progress and corner badge. No CSS, HTML, SVG or script from a shop.
2. **A rating is a claim about real customers, so the shop types it.** Stars, words, name and source all start empty. The editor says "Use only real ratings and real words of your customers, and only with their permission for a name. Messign does not check them." While it is empty, a visitor does not see it. The AI has no such component, and the shop's tone (ADR-060) never reads quotes. The rating is always written as text next to the stars ("4,8 / 5" in Turkish).
3. **The carousel moves only when the visitor moves it:** buttons, swipe or arrow keys. It is the browser's own scrolling, so it needs little script. "Resim 2 / 3" is shown and read aloud. Moving by itself belongs to PX-18.
4. **Icons are 18 drawings of our own**, one line of path data each. Together they take under 2 KB of the script, before compression. An icon says something only through the text next to it. An icon alone can get a description.
5. **A component without content never does harm.** The website leaves it out, saving works, and the design check names it (the lesson of PX-19).

### Pictures
6. **Crop, zoom, what stays in view, and a color effect are settings in the design.** The browser applies them while drawing. The picture file is never changed or copied, and Reset takes a setting back.

### Behind the pop-up
7. **The still picture is the background; the video or GIF is an extra.** The marketer is told to choose both, and the design check says so when the picture is missing. The background color lies over it (50% at first), so that words stay readable. An announcement bar has no picture.
8. **The video stays on the shop's own address (https).** Our picture storage takes PNG, JPEG and WebP only, up to 5 MB, and turns everything into WebP. Taking video would need a different storage path and would put its traffic on our bill. The address follows the same rule as pictures, and it goes into a `<video>` or `<img>` element only, never an embed or iframe.
9. **At most 5 MB, checked by our server when the address is entered.** The server reads the file once through the existing protected fetcher (https, no private networks, at most 5 MB, 20 seconds), looks at the first bytes and keeps nothing. A YouTube page or a QuickTime file is refused with a reason. Only an admin of that shop can ask.
10. **When it loads and plays:**

| Situation | What the visitor sees |
|---|---|
| Pop-up not open, or not on the screen | Nothing is requested |
| Normal | The picture first, then the video: muted, looping, inside the page |
| "Reduce motion", data saving, or a 2G or 3G line | The picture. The video or GIF is never requested |
| Autoplay refused (for example an iPhone in low power mode) | The picture. We ask once more after a second, then stop |
| File gone or not playable | The picture |
| No picture chosen | The background color |

11. **A visitor can always stop the motion** with a button that covers no content. A GIF cannot be paused, so it is taken away and the picture shows.

### Older scripts
12. The website script's address changes with its content, and the loader is kept for 5 minutes. So a page that was already open, or loaded within those minutes, can meet a new design with the previous script. This was tested with the actual previous build: the new components are left out, the rest works, a color effect or crop is missing, and the color shows instead of a background picture. No error.

## Not built: AI for pictures

Every picture would cost money, so this waits for the owner. fal.ai already makes marketing pictures in this repository. Its published prices on 30 December 2026:

| What | Service | Price |
|---|---|---|
| Remove a background | [Bria RMBG 2.0](https://fal.ai/models/fal-ai/bria/background/remove) | $0.018 per picture ($18 for 1,000) |
| Remove a background, open model | [BiRefNet](https://fal.ai/models/fal-ai/birefnet) | by computing time; its page shows $0, so the real price is not known |
| Make a picture, default model here | [FLUX.1 dev](https://fal.ai/models/fal-ai/flux/dev) | $0.025 per megapixel; 1080×1080 counts as 2, so $0.05 |
| Make a picture, model used for Instagram | [FLUX1.1 pro](https://fal.ai/models/fal-ai/flux-pro/v1.1) | $0.04 per megapixel, so $0.08 |
| Change a photo | [FLUX Kontext pro](https://fal.ai/models/fal-ai/flux-pro/kontext) | $0.04 per picture |

Background removal is not connected in the code yet. If it is wanted: Bria, on the shop's monthly AI budget, with the price shown before the click.

## Rejected

- **A live visitor count.** Most shops do not send reliable data, so the number would be made up.
- **Example ratings in a new component.** An example that is forgotten becomes a false claim.
- **Uploading video to us.** See 8.
- **A picture service that cuts a new file.** It costs storage and loses the original.
- **An icon library or uploaded SVG.** The first makes the script larger for every shop, the second can carry script.

## Consequences

- No migration and no new setting.
- The pop-up part of the website script grows from 34.2 to 48.6 KB (11.7 to 16.8 KB compressed). It is loaded only when a website has a pop-up to show. The part that every page loads is unchanged (83.4 KB, 23.2 KB compressed).
- Pop-ups that already exist look the same. The ready-made ones were compared pixel by pixel between the old and the new script; only running countdowns differed.
- The server cannot see a file that is replaced by a larger one later, at the same address.
- The shop pays for the traffic of its video, and its server learns each visitor's address, as with pictures on the shop's own address today.
- Pictures in a carousel have no links of their own.
- **An older mistake was repaired on the way.** In a pop-up over the page, the Tab key always jumped back to the first button, so keyboard users could not reach the rest.
