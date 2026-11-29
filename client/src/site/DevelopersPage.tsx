import { CodeStage } from './compositions';
import { PageHeader, SiteContainer, useSiteMeta } from './ui';

/**
 * Developer page. It lists the endpoints that the repository defines, the authentication rule, and the integrations
 * that exist. It does not publish an API host, a documentation site, or a rate limit, because none is defined publicly.
 */
export function DevelopersPage(): JSX.Element {
  useSiteMeta(
    'Messign developers: API overview',
    'Authorised key holders can upsert customer profiles, record events and trigger journeys through the Messign API.',
  );

  return (
    <SiteContainer>
      <PageHeader
        kicker="Developers"
        title="An API for profiles, events and journeys."
        lede="API keys are provisioned per tenant. The API contract is available to authorised key holders. Each request is bound to the tenant of its key."
      />
      <div className="grid gap-12 pb-8 lg:grid-cols-2">
        <div id="api">
          <h2 className="text-[1.5rem] font-medium tracking-[-0.03em]">API overview</h2>
          <ul className="mt-4 space-y-4 text-[15px] leading-6 text-[#3d4d63]">
            <li>
              <span className="font-medium text-[#101828]">POST /api/engage/v1/profiles:upsert</span>
              <br />
              Create or update a profile by the business’s own customer ID. A grant of consent needs evidence.
            </li>
            <li>
              <span className="font-medium text-[#101828]">POST /api/engage/v1/events:track</span>
              <br />
              Record up to 500 events in one request. A repeated client event ID is recognised and not stored twice.
            </li>
            <li>
              <span className="font-medium text-[#101828]">POST /api/engage/v1/journeys/&#123;key&#125;/trigger</span>
              <br />
              Start a journey for a profile. The idempotency key is unique per journey, so a repeated request returns the same
              result.
            </li>
          </ul>
          <p className="mt-6 text-[14px] leading-6 text-[#5c6b80]">
            Send the key in the <span className="font-medium text-[#101828]">x-api-key</span> header. A body that names a
            different organisation is rejected.
          </p>
        </div>
        <CodeStage />
      </div>

      <article id="docs" className="border-t border-[#101828]/10 py-10">
        <h2 className="text-[1.5rem] font-medium tracking-[-0.03em]">Documentation</h2>
        <p className="mt-4 max-w-[42rem] text-[16px] leading-7 text-[#3d4d63]">
          The API contract is an OpenAPI document. Authorised key holders can read it. Public documentation is not published on
          this site.
        </p>
      </article>

      <article id="integrations" className="border-t border-[#101828]/10 py-10 pb-20">
        <h2 className="text-[1.5rem] font-medium tracking-[-0.03em]">Integrations</h2>
        <ul className="mt-4 max-w-[42rem] space-y-4 text-[15px] leading-7 text-[#3d4d63]">
          <li>
            <span className="font-medium text-[#101828]">Email.</span> Email is sent from an email account the business
            connects. Bounce and complaint reports arrive on a signed webhook.
          </li>
          <li>
            <span className="font-medium text-[#101828]">WhatsApp.</span> Templates are mapped to templates registered on the
            business’s own WhatsApp Business account. Setup is per business.
          </li>
          <li>
            <span className="font-medium text-[#101828]">CSV import.</span> A tenant administrator can import profiles with
            their consent evidence, and orders.
          </li>
        </ul>
      </article>
    </SiteContainer>
  );
}
