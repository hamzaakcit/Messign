import { useContext } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from '../../i18n/LocaleContext';
import { LinkResolverContext } from '../../navigation/linkResolver';
import { navigationCopy } from '../../navigation/messages';
import { SiteMark } from '../../ui';
import type { GrowthCopy } from './copy';
import './solutions.css';

/** The goals the section leads with, and the industries under them. One without a page on this build is left out. */
const goalPages = ['engagement', 'automation', 'enterprise'] as const;
const industryPages = ['ecommerce', 'fashion', 'beauty'] as const;

export function Solutions({ copy }: { copy: GrowthCopy }) {
  const locale = useLocale();
  const resolve = useContext(LinkResolverContext);
  const contact = resolve('contact', locale);
  const t = copy.solutions;
  const names = navigationCopy(locale.id).items;
  const industries = [...industryPages.map((id) => ({ href: resolve(id, locale), name: names[id] })), { href: resolve('solutions', locale), name: t.all }]
    .filter((link) => link.href);

  return <section id="solutions" className="gc-solutions gc-section" data-block="solutions" aria-labelledby="gc-solutions-title">
    <div className="gc-container">
      <header className="gc-solutions-heading">
        <SiteMark size={44} />
        <p className="gc-kicker"><span className="gc-tick" />{t.label}</p>
        <h2 id="gc-solutions-title">{copy.close}</h2>
        <p>{t.description}</p>
      </header>
      <ul className="gc-goals">
        {goalPages.map((id) => {
          const href = resolve(id, locale);
          return href && <li key={id}><Link to={href}>
            <b>{t.goals[id].name}</b><span>{t.goals[id].detail}</span><ArrowRight size={18} aria-hidden />
          </Link></li>;
        })}
      </ul>
      {industries.length > 0 && <nav className="gc-industries" aria-label={t.industries}>
        {industries.map((link) => <Link key={link.href} className="gc-link" to={link.href!}>{link.name}<ArrowRight size={16} aria-hidden /></Link>)}
      </nav>}
      <div className="gc-actions">
        <Link className="gc-primary" to="#experience">{copy.try}<ArrowRight size={18} aria-hidden /></Link>
        {contact && <Link className="gc-secondary" to={contact}>{t.contact}<ArrowRight size={18} aria-hidden /></Link>}
      </div>
    </div>
  </section>;
}
