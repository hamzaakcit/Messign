# Popup design-document normalization contract

Phase 8D.3, spec Section 4. This is the single authoritative statement of what "the same document"
means for a `PopupDesignDocument` (`sdk/src/popupSchema.ts`) across the three places that compare,
convert or validate one: the editor's adapter (`client/src/engage/popupEditor/craftSchema.ts`), the
editor's dirty-check (`client/src/engage/popupEditor/documentEquality.ts`), and the two independent
parsers (`sdk/src/popupSchema.ts`'s hand-rolled parser, `server/src/engage/website/popupSchema.ts`'s
zod schema — ADR-028's bundle-size tradeoff). Each of those modules already enforces part of this
contract on its own; this document exists so the parts agree with each other and so a future change
to any one of them has something concrete to be checked against. Regression fixtures for every rule
below live in `client/src/__tests__/engage/popupEditorCraftSchema.test.ts` (the adapter's own
round-trip suite) and `client/src/__tests__/engage/popupDocumentNormalization.test.ts` (the
equality/dirty-check rules this document adds).

## The rules

1. **Object-key order is never meaningful.** `{a:1,b:2}` and `{b:2,a:1}` are the same document, at
   every level of nesting, everywhere a document is compared for equality. This exists specifically
   because Craft.js's own engine reorders an object's keys when it merges a component's static
   `craft.props` defaults into a freshly-mounted node (`{...defaults, ...supplied}`) — a harmless
   reorder that must never read as a real edit (this was the Phase 8D.2 false-dirty-state bug, and
   recurred in 8D.3 for the property-registry's own new fields; see
   `PopupEditorShell.tsx`'s dirty-check comment). Enforced by `stableStringify` in
   `documentEquality.ts`, which sorts object keys recursively before comparing — nothing else about
   a value changes.

2. **Array and child order is always meaningful, and is never sorted.** `children: [A, B]` and
   `children: [B, A]` are different documents — order is rendering order. `stableStringify`
   deliberately serializes arrays in their given order; nothing in this codebase may sort an array to
   make an equality check pass. (Contrast with rule 1: the distinction is object keys vs. array
   elements, not "structure" in general.)

3. **An absent `children` and an explicit empty `children: []` are the same state, in both
   directions.** Enforced structurally by the adapter itself (`craftSchema.ts`), not by the
   equality layer: `popupDocumentToCraftNodes`/`craftNodesToPopupDocument` always normalize a
   childless container to `children: undefined`, never emitting `children: []`, so a document that
   arrived with an explicit empty array (a legacy save, or any other producer) still round-trips to
   the same canonical shape a brand-new container gets. This is a one-way canonicalization on write,
   not a "treat differently-shaped things as equal" rule on read — there is exactly one on-disk shape
   for "no children."

4. **Unknown properties are preserved, never stripped, by anything that claims to be comparing or
   converting a document rather than validating it.** `stableStringify` only reorders keys; it never
   deletes one. The adapter copies `props` through without inspecting individual keys. This matters
   for forward compatibility: a property this editor doesn't yet expose a control for (or a future
   schema version's new field) must survive being opened and re-saved in today's editor unchanged,
   not silently disappear because nothing here recognized it.
   **Important caveat, not a contradiction:** this is the *comparison/conversion* contract, not the
   *validation* one. The server's zod schema (`server/src/engage/website/popupSchema.ts`) uses
   `.strict()` on every node's `props` shape — an actually-unrecognized property on a `save` request
   is rejected outright at that boundary today, by design (ADR-027's validated-shape guarantee). The
   SDK's own parser (`sdk/src/popupSchema.ts`) is looser about `props` (any plain object passes) as
   defense-in-depth only, never the trust boundary. There is currently no live path by which a
   genuinely-unknown property reaches a saved document at all; this rule is about not making that
   worse than it needs to be inside the editor's own in-memory handling, and about what must change
   if/when a second schema version is introduced (see rule 7).

5. **Explicit vs. omitted defaults are a property-control concern, not a normalization-layer one.**
   Neither the adapter nor `stableStringify` invents or removes a default value — whatever a
   property control writes into `props` is exactly what round-trips and exactly what compares.
   Every property control in `propertyControls.tsx`/`propertyRegistry.ts` must therefore only write a
   key into `props` when the user actually set that value (never pre-populate every optional field
   with its visual default on first render) — otherwise opening a campaign and touching nothing would
   itself produce a diff of newly-materialized default values, which is a dirty-check regression, not
   a contract one, but the two are related: a control that always writes its default breaks rule 1's
   premise (same document ⇒ same comparison) the moment that control's own default changes in a
   later release, because an old saved document (default omitted) and a freshly-edited one (default
   now written explicitly) stop being the same document even though nothing the user did changed.

6. **Stable node identifiers are not renegotiated by anything in this pipeline.** A `PopupNode.id` is
   the Craft.js node's own key (`CRAFT_ROOT_ID` for the document root only); nothing generates a
   second id and reconciles it back. An id survives every round trip unchanged, including a
   non-conventional root id. This is what makes "the user reordered two siblings" or "the user edited
   this node's props" a diffable, per-node fact instead of a guess based on position.

7. **Legacy document shapes are out-of-scope today, by construction, and that is itself documented
   here rather than left implicit.** Exactly one `schemaVersion` (`POPUP_SCHEMA_VERSION`,
   `"popup-v1"`) currently exists; both parsers reject anything else outright
   (`sdk/src/popupSchema.ts`'s `parsePopupDesignDocument`, the server's `z.literal(POPUP_SCHEMA_VERSION)`).
   There is no live "legacy shape" to normalize yet. The one place this already matters is
   `craftSchema.ts`'s `craftNodesToPopupDocument(nodes, schemaVersion)`: its second argument
   defaults to the current `POPUP_SCHEMA_VERSION`, which is safe only because exactly one version can
   ever validate — a convenience default, not a statement that the current version is always correct.
   Every real call site must pass the *opened document's own* `schemaVersion` explicitly
   (`PopupEditorShell.tsx` does), so that the day a second version exists, saving an old-version
   document never silently upgrades it. **Do not rewrite a published campaign document's
   `schemaVersion` on save, ever, including implicitly via this default.**

8. **Nested containers (`columns`, `form`, `step`), step references, and action configuration follow
   the same rules as any other node — nothing above is leaf-type-specific.** A `step` container's
   children, a `form`'s `submitAction`, and a button's `action` object are ordinary `props`/`children`
   values: rule 1 applies to their own key order, rule 2 to a `step` container's child order (step
   content order is rendering/tab order within that step, exactly like any other container), and
   rule 6 to their ids. Action objects are validated by type-shape (the `action` discriminated union
   in both parsers — `open_url`/`close`/`next_step`/`previous_step`/`submit_form`), not freely —
   see rule 4's caveat: an action object's own shape is `.strict()`-checked server-side like any other
   prop, not exempted.

## What this document is not

It does not relax the server's validation boundary (ADR-027) or the SDK parser's safety checks
(`isSafeHttpUrl`/`isSafeImageSrc`, checked independently of the rules above and never bypassed by
them). It governs how documents already known to be valid are compared and converted, not whether an
arbitrary document is accepted.
