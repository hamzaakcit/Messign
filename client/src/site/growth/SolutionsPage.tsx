import { useLocation } from 'react-router-dom';
import { GoalPage } from '../design-gallery/growth-canvas/solution-pages/GoalPage';
import { IndustryPage } from '../design-gallery/growth-canvas/solution-pages/IndustryPage';
import { goals, sectors } from '../design-gallery/growth-canvas/solution-pages/sectors';
import { SolutionsOverview } from '../design-gallery/growth-canvas/solution-pages/SolutionsOverview';
import { PreviewPage } from './PreviewPage';
import { solutionPages, solutionPaths } from './solutionPaths';

/** Which Solutions page an address shows. */
export function SolutionsView({ path }: { path: string }): JSX.Element {
  const sector = sectors.find((id) => solutionPages[id] === path);
  if (sector) return <IndustryPage sector={sector} />;
  const goal = goals.find((id) => solutionPages[id] === path);
  return goal ? <GoalPage key={goal} goal={goal} /> : <SolutionsOverview />;
}

/** Solutions, served at /solutions and the industry and goal addresses under it, with their /en and /tr ones, for review. */
export function SolutionsPage(): JSX.Element {
  const { pathname } = useLocation();
  const path = solutionPaths.find((item) => pathname.replace(/\/$/, '').endsWith(`/${item}`)) ?? 'solutions';
  return <PreviewPage name={path}><SolutionsView path={path} /></PreviewPage>;
}
