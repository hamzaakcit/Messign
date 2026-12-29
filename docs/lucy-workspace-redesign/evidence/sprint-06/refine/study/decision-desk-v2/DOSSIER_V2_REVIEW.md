# Dossier v2 · source inspection and campaign plate

**Date:** 2026-12-24 · **Status:** working study, internally reviewed; **not** the Sprint 06 final visual baseline.

Source commit: `425686a777ef8506acb339e62faf083d470f32d5`. Fresh CI capture: [run 51592024632](https://github.com/hamzaakcit/Messign/actions/runs/51592024632), artifact 17771060606. Representative source-matched originals are in [captures/](./captures/); the full 56-image set and metrics are in the expiring CI artifact. The repository is private; links require authorized access.

## What changed

- Dossier's customer signal, journey record and journey strip open an inspectable source sheet. It states the fixture event, consent, message trail, active journey version, immature results, and the boundary of Lucy's inference. The overlay returns focus to its opener on close; Enter, Escape, and Return were exercised in the capture.
- The Still Objects draft has original generated still-life campaign artwork. The message, selected line and controls remain editable HTML. The art, brand, task, customer and journey are fictional and used only in this isolated prototype.
- Source note and photograph-hidden states remain inspectable in English and Turkish. No real tenant record, model call, save, approval, send or provider action was performed.

## What the evidence proves

The capture completed 44 Dossier/Sequence EN/TR desktop, 390 and 320 states, plus 12 Dossier source-inspection views. The scripted checks found no horizontal overflow in the measured states and exercised overlay keyboard opening/closing and focus restoration. These are headless Chrome results, not native-device, screen-reader, or participant results.

At 1440 × 900, Dossier's Resume button ends at y=536; Lucy's note and the email end around y=724. At 390 × 844 the email begins around y=935 (TR y=965); at 320 × 844 it begins around y=1064 (TR y=1059). The proposition and suggestion are visible in the first mobile frame, while the actual email is not.

## Visual assessment

The still-life image is more credible than the prior CSS vessel, and the source sheet makes Lucy's evidence boundary concrete. The image remains a campaign asset inside the email, rather than a claim that Lucy knows the catalog. The selection rule, record index and cobalt treatment connect the decision to the work item without relying entirely on the photograph.

This is **not yet the required visual quality**. On mobile, Lucy and the source cards push the email artifact well below the first screen. The 320 px decision is dense. On desktop, the editor's editable field and actions begin below the 900 px first frame; the source sheet visually competes with the work rather than remaining a compact reference. Photograph-hidden home has a large quiet column below the email. The synthetic fixture and rendered photo cannot validate live tenant data, generation, persistence or safety gates. The generated asset's provenance and publication rights require separate review before any production use.

## Next targeted pass within Sprint 06

1. Recompose the 320/390 home so a meaningful piece of the email and the exact proposed line appear together in the first view, with one clear Resume action and no automatic copy change.
2. Make the selected line, editable field and Save/Keep actions readable within a coherent desktop editing frame. Keep the email preview and Lucy's evidence boundary attached to that work.
3. Reduce the source inspector to the specific evidence that changes the decision, preserving direct access to the full underlying record in the future product.
4. Test native 200% zoom, physical keyboard, screen reader and device touch before a final visual baseline request. Prototype tests must not be presented as production capability verification.

Artifact Desk + Paper stay selected. Dossier remains a working study. Sprint 07, production implementation, PR merge and deployment remain paused.
