/**
 * The request path, as the hero illustration: your application sends an authorized request, the API applies it to the
 * key's tenant, and a response comes back. Static, so it needs no interaction to be read. Every step is an ordered list
 * item, so the sequence reads the same to a screen reader as it looks.
 *
 * Each step restates a verified check (server/src/engage/middleware/auth.ts, ingest.ts and v1Routes.ts). The example
 * customer is fictional and the host is a placeholder.
 */
const STEPS = [
  {
    title: 'Your application',
    text: 'Sends a request with an API key in the x-api-key header.',
  },
  {
    title: 'Authorized request',
    text: 'The key is checked. A missing or revoked key is refused with 401. A key without the needed scope is refused with 403.',
  },
  {
    title: 'Tenant-scoped operation',
    text: 'The operation runs for the key’s tenant. The request body cannot name another organization.',
  },
  {
    title: 'Response',
    text: 'A JSON body and a status code: 200 or 202 for success, 400 for an invalid field.',
  },
] as const;

export function RequestPath(): JSX.Element {
  return (
    <figure className="dev-path" aria-labelledby="dev-path-caption">
      <p className="dev-label">Illustrative request path · example data</p>
      <ol className="dev-path__steps">
        {STEPS.map((step, index) => (
          <li key={step.title} className="dev-path__step">
            <span className="dev-path__index" aria-hidden>
              {index + 1}
            </span>
            <p className="dev-path__title">{step.title}</p>
            <p className="dev-path__text">{step.text}</p>
          </li>
        ))}
      </ol>
      <figcaption id="dev-path-caption" className="dev-path__caption">
        One request, from your system to a tenant-scoped result. The steps run in order.
      </figcaption>
    </figure>
  );
}
