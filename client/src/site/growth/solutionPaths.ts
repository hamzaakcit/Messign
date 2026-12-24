import type { PublicRouteId } from '../release/registry';

/** The Solutions pages built so far: everything after the language in their address. */
export const solutionPages = {
  solutions: 'solutions',
  ecommerce: 'solutions/industries/e-commerce',
  fashion: 'solutions/industries/fashion',
  beauty: 'solutions/industries/beauty-cosmetics',
  cartRecovery: 'solutions/goals/cart-recovery',
  retention: 'solutions/goals/retention',
} as const satisfies Partial<Record<PublicRouteId, string>>;
export type SolutionPath = typeof solutionPages[keyof typeof solutionPages];
export const solutionPaths = Object.values(solutionPages);
