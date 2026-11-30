import { Link } from 'react-router-dom';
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
  useSiteMeta(
    'Messign developers: API overview',
    'Authorised key holders can upsert customer profiles, record events and trigger journeys through the Messign API.',
  );

  return (
    <div data-testid="site-developers">
      <section className="dev-hero" aria-labelledby="developers-title">
        <SiteContainer className="dev-hero__grid">
          <div className="dev-hero__text">
            <Kicker>Developers</Kicker>
            <h1 id="developers-title" className="dev-title">
              Send profiles, events and journey triggers from your system.
            </h1>
            <p className="dev-lede">
              The Messign Engage API accepts customer profiles, consent records, events and journey triggers. Every request carries an
              API key, and each key belongs to one tenant.
            </p>
            <div className="dev-actions">
              <PrimaryLink href="/engage">See how a team works in Engage</PrimaryLink>
              <Link to="/developers#api" className="dev-actions__link">
                Read the API overview
              </Link>
            </div>
          </div>
          <RequestPath />
        </SiteContainer>
      </section>

      <section id="api" aria-labelledby="api-heading" className="dev-band dev-band--paper">
        <SiteContainer className="dev-api">
          <div className="dev-api__intro">
            <Kicker>API overview</Kicker>
            <h2 id="api-heading" className="dev-heading">
              Three JSON POST operations, each with its own rules.
            </h2>
            <p className="dev-copy">
              Send the key in the <code>x-api-key</code> header. Pick an operation to see its request, its responses and what to know.
              The examples are text on this page. Selecting one does not send anything.
            </p>
          </div>

          <RequestExplorer />

          <div className="dev-errors">
            <h3 className="dev-errors__title">Errors every operation can return</h3>
            <ul className="dev-errors__list">
              {ERRORS.map((error) => (
                <li key={`${error.status}-${error.when}`} className="dev-errors__item">
                  <p className="dev-errors__head">
                    <span className="dev-status" data-class={Math.floor(error.status / 100)}>
                      {error.status}
                    </span>
                    <span>{error.when}</span>
                  </p>
                  <pre className="dev-code dev-code--response" tabIndex={0} role="region" aria-label={`Error ${error.status}`}>
                    <code>{error.body}</code>
                  </pre>
                </li>
              ))}
            </ul>
          </div>
        </SiteContainer>
      </section>

      <section id="tenant" aria-labelledby="tenant-heading" className="dev-band dev-band--navy">
        <SiteContainer className="dev-tenant">
          <div className="dev-tenant__intro">
            <Kicker tone="ink">Authentication and tenants</Kicker>
            <h2 id="tenant-heading" className="dev-heading dev-heading--ink">
              Each request is bound to the tenant of its key.
            </h2>
          </div>

          <ol className="dev-tenant__flow" aria-label="How a request is checked">
            <li className="dev-tenant__step">
              <p className="dev-tenant__label">API key</p>
              <p className="dev-tenant__text">
                Sent in the <code>x-api-key</code> header. A missing, malformed, unknown or revoked key is refused with 401.
              </p>
            </li>
            <li className="dev-tenant__step">
              <p className="dev-tenant__label">Tenant scope</p>
              <p className="dev-tenant__text">
                The tenant comes from the key record. It never comes from the body or the headers. A body that names an organization
                is refused with 400.
              </p>
            </li>
            <li className="dev-tenant__step">
              <p className="dev-tenant__label">Permitted request</p>
              <p className="dev-tenant__text">
                Each key holds scopes. Profiles and events need <code>ingest</code>. Journey triggers need{' '}
                <code>journeys:trigger</code>. A missing scope is refused with 403.
              </p>
            </li>
          </ol>

          <div className="dev-rules">
            <h3 className="dev-rules__title">Behaviour you can rely on</h3>
            <ul className="dev-rules__list">
              <li>
                <span className="dev-rules__op">Profiles</span> One active email and one active phone per profile. A changed value
                keeps the earlier one as history.
              </li>
              <li>
                <span className="dev-rules__op">Events</span> A <code>client_event_id</code> is stored once. A repeat returns{' '}
                <code>duplicate</code> and stores nothing.
              </li>
              <li>
                <span className="dev-rules__op">Journey triggers</span> One enrolment per idempotency key. The same request again
                returns the first answer. A different request with the same key is refused with 409.
              </li>
              <li>
                <span className="dev-rules__op">Tenants</span> A key from one tenant cannot trigger a journey, or record an event for a
                profile, in another tenant. Tests cover both cases.
              </li>
            </ul>
            <p className="dev-note dev-note--ink">
              Keys are issued for a tenant by a platform administrator. This page does not issue keys, and it shows no key.
            </p>
          </div>
        </SiteContainer>
      </section>

      <section id="integrations" aria-labelledby="integrations-heading" className="dev-band dev-band--mist">
        <SiteContainer className="dev-integrations">
          <div className="dev-integrations__intro">
            <Kicker>Integrations</Kicker>
            <h2 id="integrations-heading" className="dev-heading">
              What the API writes is what Engage shows.
            </h2>
            <p className="dev-copy">
              Profiles, consent and events sent through the API become the records in Engage: the customer’s profile, consent history
              and journey enrolments. An accepted event also prompts the journey engine to evaluate it.
            </p>
          </div>
          <ul className="dev-integrations__list">
            <li className="dev-integration">
              <p className="dev-integration__title">Email</p>
              <p className="dev-integration__text">
                Sent from an email account the business connects. Bounce and complaint reports arrive on a signed webhook, and an
                address is suppressed when a report says so. Live sending needs readiness items recorded for the business.
              </p>
            </li>
            <li className="dev-integration">
              <p className="dev-integration__title">WhatsApp</p>
              <p className="dev-integration__text">
                Messages use templates registered on the business’s own WhatsApp Business account. Setup is per business. Live
                verification with a business’s account is a setup step, not a property of this page.
              </p>
            </li>
            <li className="dev-integration">
              <p className="dev-integration__title">CSV import</p>
              <p className="dev-integration__text">
                A tenant administrator imports profiles with their consent evidence, and orders. The import needs an administrator’s
                session, not an API key.
              </p>
            </li>
          </ul>
        </SiteContainer>
      </section>

      <section id="docs" aria-labelledby="docs-heading" className="dev-band dev-band--paper">
        <SiteContainer className="dev-docs">
          <Kicker>Documentation</Kicker>
          <h2 id="docs-heading" className="dev-heading">
            The contract is available to key holders. A public site is not published.
          </h2>
          <p className="dev-copy">
            The API contract is an OpenAPI document. Authorised key holders can read it from the API service. No public documentation
            site is published, so this page links to none.
          </p>
        </SiteContainer>
      </section>

      <section className="dev-band dev-band--navy dev-closing" aria-labelledby="developers-closing-heading">
        <SiteContainer className="dev-closing__grid">
          <div>
            <Kicker tone="ink">Next</Kicker>
            <h2 id="developers-closing-heading" className="dev-heading dev-heading--ink">
              See the workflow these requests feed, or log in to your workspace.
            </h2>
          </div>
          <nav aria-label="Next steps" className="dev-closing__links">
            <Link to="/engage" className="dev-closing__link">
              How a team works in Engage
            </Link>
            <Link to="/engage#journeys" className="dev-closing__link">
              Journeys and triggers
            </Link>
            <Link to="/company" className="dev-closing__link">
              About Messign
            </Link>
            <Link to="/login" className="dev-closing__link">
              Log in to your workspace
            </Link>
          </nav>
        </SiteContainer>
      </section>
    </div>
  );
}
