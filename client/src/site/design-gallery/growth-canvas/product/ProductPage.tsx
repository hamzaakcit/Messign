import { useContext, type ReactNode } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from '../../../i18n/LocaleContext';
import { LinkResolverContext } from '../../../navigation/linkResolver';
import type { PublicRouteId } from '../../../release/registry';
import { useSiteMeta } from '../../../ui';
import './product.css';

/**
 * Everything a product page says, in one language. A product page supplies this, its hero picture and its signature
 * demo; the five blocks around them are the same on every product page.
 */
export type ProductPageContent = {
  title: string;
  hero: { kicker: string; headline: string; lede: string; notice: string; demo: string; access: string };
  experience: { title: string; text: string; example: string };
  capabilities: {
    title: string;
    groups: ReadonlyArray<{ id: string; owner: string; title: string; items: readonly string[] }>;
  };
  /** Each use case is a short path: what it starts from, who it goes to, what is sent. */
  useCases: { title: string; items: ReadonlyArray<{ title: string; text: string; flow: readonly string[] }> };
  faq: {
    title: string;
    items: ReadonlyArray<{ question: string; answer: string; link?: { route: PublicRouteId; label: string } }>;
  };
  related: { title: string; items: ReadonlyArray<{ route: PublicRouteId; title: string; text: string; link: string }> };
  close: { title: string; text: string; experience: string; access: string; signIn: string };
};

type Props = {
  content: ProductPageContent;
  /** The anchor of the signature demo, which the hero links to. */
  demoId: string;
  /** The hero picture of the product's screen. */
  visual: ReactNode;
  /** A small picture for each capability group, by its id. It repeats the text beside it, so it is decorative. */
  visuals: Record<string, ReactNode>;
  /** The signature demo. */
  children: ReactNode;
};

/** The end of a page: the way into the prepared examples, how to get access, and sign in. `to` names one example instead of the start page. */
export function PageClose({ close, to }: { close: Omit<ProductPageContent['close'], 'experience'> & { experience?: string }; to?: string | null }) {
  const locale = useLocale();
  const resolve = useContext(LinkResolverContext);
  const experience = close.experience && (to ?? resolve('experience', locale));
  const contact = resolve('contact', locale);
  return <div className="gc-pp-close">
    <h3>{close.title}</h3>
    <p>{close.text}</p>
    <div className="gc-actions">
      {experience && <Link className="gc-primary" to={experience}>{close.experience}<ArrowRight size={18} aria-hidden /></Link>}
      {contact && <Link className={experience ? 'gc-secondary' : 'gc-primary'} to={contact}>{close.access}</Link>}
      <Link className="gc-link" to="/login">{close.signIn}</Link>
    </div>
  </div>;
}

/**
 * The five-block product page: outcome hero, signature demo, capabilities, use cases with questions, and related
 * products with the way into the examples. A destination that has no page on this build is left out.
 */
export function ProductPage({ content, demoId, visual, visuals, children }: Props) {
  const locale = useLocale();
  const resolve = useContext(LinkResolverContext);
  const contact = resolve('contact', locale);

  useSiteMeta(content.title, content.hero.lede);

  const { hero, capabilities, useCases, faq, related, close } = content;

  return <div className="gc-pp">
    <header className="gc-pp-hero" data-block="hero">
      <div className="gc-container gc-pp-hero-grid">
        <div>
          <p className="gc-kicker"><span className="gc-tick" />{hero.kicker}</p>
          <h1>{hero.headline}</h1>
          <p className="gc-pp-lede">{hero.lede}</p>
          <div className="gc-actions gc-pp-actions">
            <Link className="gc-primary" to={`#${demoId}`}>{hero.demo}<ArrowRight size={18} aria-hidden /></Link>
            {contact && <Link className="gc-secondary" to={contact}>{hero.access}</Link>}
          </div>
          <p className="gc-pp-notice">{hero.notice}</p>
        </div>
        {visual}
      </div>
    </header>

    <section id={demoId} className="gc-pp-section" data-block="experience" aria-labelledby="gc-pp-experience-title">
      <div className="gc-container">
        <div className="gc-pp-heading">
          <h2 id="gc-pp-experience-title">{content.experience.title}</h2>
          <p>{content.experience.text}</p>
          <p className="gc-pp-tag">{content.experience.example}</p>
        </div>
        {children}
      </div>
    </section>

    <section className="gc-pp-section" data-block="capabilities" aria-labelledby="gc-pp-capabilities-title">
      <div className="gc-container">
        <h2 id="gc-pp-capabilities-title">{capabilities.title}</h2>
        <ul className="gc-pp-cards">
          {capabilities.groups.map((group) => <li key={group.id} className="gc-pp-card">
            <div className="gc-pp-vignette" aria-hidden="true">{visuals[group.id]}</div>
            <div>
              <p className="gc-pp-owner">{group.owner}</p>
              <h3>{group.title}</h3>
              <ul className="gc-pp-checks">{group.items.map((item) => <li key={item}><Check size={15} aria-hidden />{item}</li>)}</ul>
            </div>
          </li>)}
        </ul>
      </div>
    </section>

    <section className="gc-pp-section" data-block="use-cases" aria-labelledby="gc-pp-use-title">
      <div className="gc-container">
        <h2 id="gc-pp-use-title">{useCases.title}</h2>
        <ul className="gc-pp-uses">
          {useCases.items.map((item) => <li key={item.title} className="gc-pp-card">
            <h3>{item.title}</h3>
            <p>{item.text}</p>
            <ol className="gc-pp-flow">{item.flow.map((node) => <li key={node}>{node}</li>)}</ol>
          </li>)}
        </ul>
        <div className="gc-pp-faq">
          <h3>{faq.title}</h3>
          <div>
          {faq.items.map((item) => {
            const href = item.link && resolve(item.link.route, locale);
            return <details key={item.question}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
              {href && <Link className="gc-link" to={href}>{item.link!.label}<ArrowRight size={16} aria-hidden /></Link>}
            </details>;
          })}
          </div>
        </div>
      </div>
    </section>

    <section className="gc-pp-section" data-block="related" aria-labelledby="gc-pp-related-title">
      <div className="gc-container">
        <h2 id="gc-pp-related-title">{related.title}</h2>
        <ul className="gc-pp-related">
          {related.items.map((item) => {
            const href = resolve(item.route, locale);
            return href && <li key={item.route} className="gc-pp-card">
              <h3>{item.title}</h3>
              <p>{item.text}</p>
              <Link className="gc-link" to={href}>{item.link}<ArrowRight size={16} aria-hidden /></Link>
            </li>;
          })}
        </ul>
        <PageClose close={close} />
      </div>
    </section>
  </div>;
}
