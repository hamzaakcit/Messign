# ADR-054: The browser's notification question comes before any request

- **Status:** accepted, 2026-12-28 (PX-14). Replaces decision 4 of ADR-035.
- **Context:** `pushSubscribe` first loaded the cookie policy and created the visitor, then asked for permission, so that no question was wasted on somebody who cannot be subscribed. Safari on an iPhone shows its question only while the press counts. After two requests it does not, and it answers "denied" by itself. Every new visitor on an iPhone had to press twice (seen on a real iPhone and in the simulator, 2026-12-28).
- **Decision:**
  1. **Nothing waits between the press and the question.** Before it, only what the browser already holds is looked at: the stored cookie choice, and whether a visitor is ruled out here.
  2. **The published policy and the visitor come after a yes.** They still decide: without both there is no subscription. Somebody who says no gets no visitor ID.
  3. **What the browser keeps counts, not the answer it gives.** "Denied" while the browser still says "default" means the question was not shown, so it is counted as "unanswered" and not as a refusal.
  4. **After the yes, nothing waits without a reason, and the button says so** (added 2026-12-29). The site's key is fetched beside the policy, and the worker starts beside the visitor. The push service can still take many seconds, so the button says "Turning on…". If the server then creates no visitor, the browser has our worker without a subscription, which does nothing.
- **Consequences:** + one press on an iPhone. − If the server cannot create a visitor, or the shop published a new policy a moment ago, the visitor has said yes and is not subscribed. The next press needs no question. A pop-up checks the published policy before it appears, so this is mostly about a shop's own button.
