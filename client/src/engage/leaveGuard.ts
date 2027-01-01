/** Lets an editor stop a hub tab change while a draft is unsaved. The second row: places of the new frame (ADR-062). */

export type EngageLeaveTab = 'lucy' | 'customers' | 'journeys' | 'campaigns' | 'segments' | 'templates' | 'lucy-messages' | 'website' | 'settings'
  | 'customers-add' | 'site-popups' | 'site-results' | 'site-setup' | 'settings-rules' | 'brand' | 'account' | 'offers';

type LeaveGuard = (next: EngageLeaveTab) => boolean;

let guard: LeaveGuard | null = null;

/** Registers the current editor's check. A null guard always allows the change. */
export function setEngageLeaveGuard(next: LeaveGuard | null): void {
  guard = next;
}

/** Returns false when the registered editor refuses the tab change. */
export function allowEngageLeave(next: EngageLeaveTab): boolean {
  return guard ? guard(next) : true;
}
