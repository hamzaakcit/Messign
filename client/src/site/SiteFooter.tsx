import { Link } from 'react-router-dom';
import { SITE_MENUS } from './content';
import { useCatalog } from './i18n/LocaleContext';
import { useSiteHref } from './i18n/hooks';
import { linkCopy } from './SiteNav';
import { SiteContainer } from './ui';

/** Closing links. Every destination is a page on this site or the sign-in page. */
export function SiteFooter(): JSX.Element {
  const catalog = useCatalog();
  const hrefFor = useSiteHref();
  return (
    <footer className="border-t border-[#101828]/10 bg-[#f3f5f8]">
      <SiteContainer className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-3">
        {SITE_MENUS.map((menu) => (
          <div key={menu.id}>
            <h2 className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#1a56db]">{catalog.chrome.menus[menu.id].label}</h2>
            <ul className="mt-4 space-y-2">
              {menu.links.map((link) => (
                <li key={`${menu.id}-${link.href}`}>
                  <Link to={hrefFor(link.href)} className="text-[14px] text-[#3d4d63] hover:text-[#101828]">
                    {linkCopy(catalog, menu.id, link.key).label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </SiteContainer>
      <SiteContainer className="flex flex-col gap-3 border-t border-[#101828]/10 py-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-[#3d4d63]">{catalog.chrome.footerTagline}</p>
        <div className="flex gap-4 text-[13px]">
          <Link to={hrefFor('/engage')} className="text-[#101828] hover:underline">{catalog.chrome.exploreEngage}</Link>
          <Link to="/login" className="text-[#101828] hover:underline">{catalog.chrome.login}</Link>
        </div>
      </SiteContainer>
    </footer>
  );
}
