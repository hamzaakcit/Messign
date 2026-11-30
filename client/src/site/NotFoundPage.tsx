import { Link } from 'react-router-dom';
import { PrimaryLink, SecondaryLink, SiteContainer, useSiteMeta } from './ui';

/**
 * Public not-found page. It is rendered for unknown public addresses and unknown solution slugs. It does not claim an
 * HTTP 404 status: the hosting configuration is outside this page, and the page only says what the visitor can do next.
 */
export function SiteNotFound(): JSX.Element {
  useSiteMeta(
    'Page not found: Messign',
    'This page has moved or does not exist. Explore Engage or return to the Messign home page.',
  );

  return (
    <SiteContainer>
      <section className="max-w-[40rem] pb-24 pt-20 sm:pt-28" aria-labelledby="not-found-heading">
        <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#1a56db]">Messign</p>
        <h1 id="not-found-heading" className="mt-4 text-[clamp(2.1rem,4.4vw,3.25rem)] font-medium leading-[1.05] tracking-[-0.035em] text-[#101828]">
          This page has moved or does not exist.
        </h1>
        <p className="mt-5 text-[17px] leading-7 text-[#3d4d63]">
          You can read how a team works in Engage, or return to the home page.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <PrimaryLink href="/engage">Explore Engage</PrimaryLink>
          <SecondaryLink href="/">Back to home</SecondaryLink>
        </div>
        <p className="mt-10 text-[14px] text-[#5c6b80]">
          Signed-in customers can go to <Link to="/login" className="font-medium text-[#1a56db] hover:underline">Login</Link>.
        </p>
      </section>
    </SiteContainer>
  );
}
