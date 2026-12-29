# Messign Engage · Sprint 06 final refinement candidate

This is an **isolated, synthetic design prototype**, edited from the owner's Sprint 06 refinement ZIP. It is not the authenticated product. Artifact Desk is the founder-selected direction. Final visual baseline approval remains open. Sprint 07 has not started.

Open `prototype.html` locally. Query examples:

| Purpose | Query |
| --- | --- |
| A first screen | `?dir=a&lang=en&state=home` |
| C first screen | `?dir=c&lang=tr&state=home` |
| A selected copy | `?dir=a&lang=en&state=copy&block=body&copy=tight` |
| C image edit | `?dir=c&lang=tr&state=image&block=hero&copy=tight&image=stems` |
| A saved combined version | `?dir=a&lang=en&state=saved&saved=1&copy=tight&image=stems` |
| C author review | `?dir=c&lang=en&state=review&role=author&copy=tight&image=stems` |
| C reviewer comparison | `?dir=c&lang=en&state=review&role=reviewer&copy=tight&image=stems` |
| Artifact Desk home | `?dir=desk&lang=en&state=home` |
| Artifact Desk, review one-bouquet change | `?dir=desk&lang=en&state=selected&block=body&answer=bouquet` |
| Artifact Desk, review collection change | `?dir=desk&lang=en&state=selected&block=cta&answer=collection` |
| Artifact Desk unsaved bouquet line | `?dir=desk&lang=tr&state=copy&block=body&copy=tight&answer=bouquet` |
| Artifact Desk reviewer comparison | `?dir=desk&lang=en&state=review&role=reviewer&copy=tight&image=stems` |
| Grammar without Lilyana imagery | `?dir=desk&lang=en&state=home&plain=1` |
| Corrected Paper study home | `study/study.html?treat=paper&lang=en&state=home` |
| Ink visual study home | `study/study.html?treat=ink&lang=en&state=home` |

The home first screen compares A · Artifact Desk and C · Open Studio using fictional Lilyana record EM-204. B · Creative Stage remains available as a first-screen comparison, without expanded editing. `dir=desk` is the selected Artifact Desk direction with the founder-selected Paper treatment. A, B, and C remain comparison history. The pre-craft source remains available at commit `ffa97374`. The previous craft captures remain in `captures/craft/`. The rebuilt desktop composition is in `captures/compose/`. The first-line anchor captures are in `captures/anchor/`. The visual-authorship captures are in `captures/authorship/`. The selected-direction refinement captures are in `captures/refine/`. The final-baseline captures are in `captures/baseline/`. The first Paper/Ink study is in `study/captures/`. The corrected Paper study is in `study/captures/paper-correction/`. The integrated Paper desk captures are in `captures/paper/`. The artifact-first mobile render of founder source `8617cef4` is in `captures/paper-mobile/`. A later recheck of that source is in `captures/paper-8617-recheck/`. The source-order and 320 px fit recapture from `64d248e0` is in `captures/paper-recheck/`. Earlier `captures/paper/` frames from `36ece5ad` are comparison history. All content and customer records are invented.

## Walkthrough

1. On A or C home, apply Lucy's suggested line or resume the draft. On Artifact Desk home, Resume draft is the primary action. Lucy asks whether the campaign is for one bouquet or the winter collection. Reviewing an answer shows the exact field change before it enters the draft. Using that wording leaves the draft unsaved until Save version. Keep current draft dismisses the suggestion.
2. Select the first-line block, edit it, select the image, and choose the bouquet detail. The URL carries both changes through preview and save in this local prototype.
3. Save version 3. Return to Lucy and resume it; the saved copy and image remain visible.
4. Request review. The prototype explicitly switches to a simulated reviewer perspective, which can approve version 3. Approval does not schedule or send.
5. Change the audience. Version 4 of **the same EM-204** is compared with approved version 3. The author cannot approve it. Open the simulated reviewer perspective to approve version 4. Schedule and Send remain unavailable.
6. Customers, Journeys, and Campaigns open directly from the navigation without a conversation. The unrelated CP-044 weekend campaign stays a separate record.

`node prototype-smoke.cjs` checks source rendering and state transfer across A/C × EN/TR, including copy plus image, direct records, roles, and version comparison. It is **not** visual, accessibility, browser, tenant, provider, or production verification.

The three supplied Lilyana photographs come from the owner's source ZIP. Their publication rights have not been validated here. No external action or backend request is performed. See `REVIEW_NOTES.md` for the acceptance boundary.
