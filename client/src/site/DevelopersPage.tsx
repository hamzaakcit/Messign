import { Link } from 'react-router-dom';
import { useCatalog } from './i18n/LocaleContext';
import { useSiteHref } from './i18n/hooks';
import { format } from './i18n/format';
import { renderRich } from './i18n/rich';
import { ERRORS } from './developers/examples';
import { RequestExplorer } from './developers/RequestExplorer';
import { RequestPath } from './developers/RequestPath';
import { Kicker, PrimaryLink, SiteContainer, useSiteMeta } from './ui';

/**
 * Developer page. It explains the Engage API for a technical evaluator: the operations, the request examples, how a key maps
 * to a tenant, the behaviour the tests verify, and how the API feeds the Engage workflow.
 *
 * Retained destinations: /developers, and the anchors #api, #integrations and #docs. The API origin is not published, no
 * OpenAPI link is given, and no key is shown. Every example is checked against the server contract (see ./developers/examples.ts).
 */
export function DevelopersPage(): JSX.Element {
  const catalog = useCatalog();
  const hrefFor = useSiteHref();
  const copy = catalog.developers;
  useSiteMeta(copy.meta.title, copy.meta.description);

  return (
    <div data-testid="site-developers">
      <section className="dev-hero" aria-labelledby="developers-title">
        <SiteContainer className="dev-hero__grid">
          <div className="dev-hero__text">
            <Kicker>{copy.hero.kicker}</Kicker>
            <h1 id="developers-title" className="dev-title">
              {copy.hero.title}
            </h1>
            <p className="dev-lede">{copy.hero.lede}</p>
            <div className="dev-actions">
              <PrimaryLink href="/engage">{copy.hero.engage}</PrimaryLink>
              <Link to={hrefFor('/developers#api')} className="dev-actions__link">
                {copy.hero.api}
              </Link>
            </div>
          </div>
          <RequestPath />
        </SiteContainer>
      </section>

      <section id="api" aria-labelledby="api-heading" className="dev-band dev-band--paper">
        <SiteContainer className="dev-api">
          <div className="dev-api__intro">
            <Kicker>{copy.api.kicker}</Kicker>
            <h2 id="api-heading" className="dev-heading">
              {copy.api.title}
            </h2>
            <p className="dev-copy">{renderRich(copy.api.intro)}</p>
          </div>

          <RequestExplorer />

          <div className="dev-errors">
            <h3 className="dev-errors__title">{copy.api.errorsTitle}</h3>
            <ul className="dev-errors__list">
              {ERRORS.map((error, index) => {
                const when = copy.api.errors[index];
                if (when === undefined) throw new Error(`No error description for error ${index}.`);
                return (
                  <li key={`${error.status}-${index}`} className="dev-errors__item">
                    <p className="dev-errors__head">
                      <span className="dev-status" data-class={Math.floor(error.status / 100)}>
                        {error.status}
                      </span>
                      <span>{when}</span>
                    </p>
                    <pre
                      className="dev-code dev-code--response"
                      tabIndex={0}
                      role="region"
                      aria-label={format(copy.api.errorRegion, { status: error.status })}
                    >
                      <code>{error.body}</code>
                    </pre>
                  </li>
                );
              })}
            </ul>
          </div>
        </SiteContainer>
      </section>

      <section id="tenant" aria-labelledby="tenant-heading" className="dev-band dev-band--navy">
        <SiteContainer className="dev-tenant">
          <div className="dev-tenant__intro">
            <Kicker tone="ink">{copy.tenant.kicker}</Kicker>
            <h2 id="tenant-heading" className="dev-heading dev-heading--ink">
              {copy.tenant.title}
            </h2>
          </div>

          <ol className="dev-tenant__flow" aria-label={copy.tenant.flowLabel}>
            <li className="dev-tenant__step">
              <p className="dev-tenant__label">{copy.tenant.steps.key.label}</p>
              <p className="dev-tenant__text">{renderRich(copy.tenant.steps.key.text)}</p>
            </li>
            <li className="dev-tenant__step">
              <p className="dev-tenant__label">{copy.tenant.steps.scope.label}</p>
              <p className="dev-tenant__text">{copy.tenant.steps.scope.text}</p>
            </li>
            <li className="dev-tenant__step">
              <p className="dev-tenant__label">{copy.tenant.steps.permitted.label}</p>
              <p className="dev-tenant__text">{renderRich(copy.tenant.steps.permitted.text)}</p>
            </li>
          </ol>

          <div className="dev-rules">
            <h3 className="dev-rules__title">{copy.tenant.rulesTitle}</h3>
            <ul className="dev-rules__list">
              <li>
                <span className="dev-rules__op">{copy.tenant.rules.profiles.label}</span> {copy.tenant.rules.profiles.text}
              </li>
              <li>
                <span className="dev-rules__op">{copy.tenant.rules.events.label}</span> {renderRich(copy.tenant.rules.events.text)}
              </li>
              <li>
                <span className="dev-rules__op">{copy.tenant.rules.triggers.label}</span> {copy.tenant.rules.triggers.text}
              </li>
              <li>
                <span className="dev-rules__op">{copy.tenant.rules.tenants.label}</span> {copy.tenant.rules.tenants.text}
              </li>
            </ul>
            <p className="dev-note dev-note--ink">{copy.tenant.keyNote}</p>
          </div>
        </SiteContainer>
      </section>

      <section id="integrations" aria-labelledby="integrations-heading" className="dev-band dev-band--mist">
        <SiteContainer className="dev-integrations">
          <div className="dev-integrations__intro">
            <Kicker>{copy.integrations.kicker}</Kicker>
            <h2 id="integrations-heading" className="dev-heading">
              {copy.integrations.title}
            </h2>
            <p className="dev-copy">{copy.integrations.text}</p>
          </div>
          <ul className="dev-integrations__list">
            <li className="dev-integration">
              <p className="dev-integration__title">{copy.integrations.items.email.title}</p>
              <p className="dev-integration__text">{copy.integrations.items.email.text}</p>
            </li>
            <li className="dev-integration">
              <p className="dev-integration__title">{copy.integrations.items.whatsapp.title}</p>
              <p className="dev-integration__text">{copy.integrations.items.whatsapp.text}</p>
            </li>
            <li className="dev-integration">
              <p className="dev-integration__title">{copy.integrations.items.csv.title}</p>
              <p className="dev-integration__text">{copy.integrations.items.csv.text}</p>
            </li>
          </ul>
        </SiteContainer>
      </section>

      <section id="docs" aria-labelledby="docs-heading" className="dev-band dev-band--paper">
        <SiteContainer className="dev-docs">
          <Kicker>{copy.docs.kicker}</Kicker>
          <h2 id="docs-heading" className="dev-heading">
            {copy.docs.title}
          </h2>
          <p className="dev-copy">{copy.docs.text}</p>
        </SiteContainer>
      </section>

      <section className="dev-band dev-band--navy dev-closing" aria-labelledby="developers-closing-heading">
        <SiteContainer className="dev-closing__grid">
          <div>
            <Kicker tone="ink">{copy.closing.kicker}</Kicker>
            <h2 id="developers-closing-heading" className="dev-heading dev-heading--ink">
              {copy.closing.title}
            </h2>
          </div>
          <nav aria-label={copy.closing.navLabel} className="dev-closing__links">
            <Link to={hrefFor('/engage')} className="dev-closing__link">
              {copy.closing.engage}
            </Link>
            <Link to={hrefFor('/engage#journeys')} className="dev-closing__link">
              {copy.closing.journeys}
            </Link>
            <Link to={hrefFor('/company')} className="dev-closing__link">
              {copy.closing.about}
            </Link>
            <Link to="/login" className="dev-closing__link">
              {copy.closing.login}
            </Link>
          </nav>
        </SiteContainer>
      </section>
    </div>
  );
}
