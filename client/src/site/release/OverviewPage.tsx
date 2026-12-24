import { Link } from 'react-router-dom';
import { useLocale } from '../i18n/LocaleContext';
import { PageHeader, SiteContainer, useSiteMeta } from '../ui';
import { releaseMessages } from './messages';
import { PUBLIC_CONTENT } from './registry';
import { releasePath } from './request';
import { LUCY_NAV_ANCHORS, NAVIGATION_ENABLED } from '../navigation/registry';

export function OverviewPage({ id }: { id: 'lucy' | 'solutions' | 'experience' | 'resources' }) {
  const locale = useLocale();
  const copy = releaseMessages(locale.id)[id];
  useSiteMeta(`${copy.title} | Messign`, copy.description);
  return (
    <SiteContainer>
      <PageHeader kicker="Messign" title={copy.title} lede={copy.intro} />
      <div className="space-y-10 pb-20">
        {copy.sections.map((entry, index) => (
          <article key={entry.heading} id={NAVIGATION_ENABLED && id === 'lucy' ? LUCY_NAV_ANCHORS[index] : undefined}
            className="max-w-[42rem] border-t border-[#101828]/10 pt-8">
            <h2 className="text-[1.5rem] font-medium tracking-[-0.03em]">{entry.heading}</h2>
            <p className="mt-3 text-[16px] leading-7 text-[#3d4d63]">{entry.body}</p>
            <Link className="mt-4 inline-block font-medium text-[#1a56db]"
              to={entry.destination === 'signIn' ? '/login' : releasePath(PUBLIC_CONTENT[entry.destination].path, locale)}>
              {entry.label}
            </Link>
          </article>
        ))}
      </div>
    </SiteContainer>
  );
}
