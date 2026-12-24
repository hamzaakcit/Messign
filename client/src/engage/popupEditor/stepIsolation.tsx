import { createContext, useContext, useState, type ReactNode } from 'react';

/**
 * Editor-side step isolation (Phase 8D.5E, architecture doc §4.4/8D.5E): which root-level step's subtree
 * the canvas currently shows. Deliberately plain React state in a context — never a Craft prop, never a
 * Craft action - so it can never touch the document or open a history entry, and so the Layers panel
 * (which only ever reads Craft's own `state.nodes`) is structurally unaffected by it, the same "pure view
 * state" pattern `PropertiesPanel.tsx`'s breakpoint selector (8D.5C) already established.
 *
 * `activeStepId: null` means "no isolation" - every step (if any) renders normally. This is the correct
 * default for every format that isn't `multi_step` (where `<StepIsolationProvider>` is never even reached
 * for `step`-type content to begin with) and for a `multi_step` campaign with no steps yet; `StepStrip`
 * is responsible for moving it to the first step once steps exist, so the canvas never shows every step
 * stacked on top of each other during ordinary multi-step authoring.
 */

interface StepIsolationValue {
  activeStepId: string | null;
  setActiveStepId: (id: string | null) => void;
}

const StepIsolationContext = createContext<StepIsolationValue | null>(null);

export function StepIsolationProvider({ children }: { children: ReactNode }): JSX.Element {
  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  return <StepIsolationContext.Provider value={{ activeStepId, setActiveStepId }}>{children}</StepIsolationContext.Provider>;
}

/** Outside a provider - every non-multi_step editor surface, and any test that mounts a `step` node
 * without one - this resolves to "no isolation" rather than throwing, since `Step.craft`'s component is
 * reachable from format types that never mount `StepIsolationProvider` at all. */
export function useStepIsolation(): StepIsolationValue {
  return useContext(StepIsolationContext) ?? { activeStepId: null, setActiveStepId: () => {} };
}
