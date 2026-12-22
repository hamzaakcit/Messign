import { useContext } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from '../../i18n/LocaleContext';
import { LinkResolverContext } from '../../navigation/linkResolver';
import { SiteMark } from '../../ui';
import type { GrowthCopy } from './copy';
import './solutions.css';

/** The goal pages that exist. Industry pages are reserved until their content gate, so none are offered here. */
const goalPages = ['engagement', 'automation', 'enterprise'] as const;

export function Solutions({ copy }: { copy: GrowthCopy }) {
  const locale = useLocale();
  const resolve = useContext(LinkResolverContext);
  const contact = resolve('contact', locale);
  const t = copy.solutions;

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
      <div className="gc-actions">
        <Link className="gc-primary" to="#experience">{copy.try}<ArrowRight size={18} aria-hidden /></Link>
        {contact && <Link className="gc-secondary" to={contact}>{t.contact}<ArrowRight size={18} aria-hidden /></Link>}
      </div>
    </div>
  </section>;
}
