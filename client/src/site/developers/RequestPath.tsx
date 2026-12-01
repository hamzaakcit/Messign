import { useCatalog } from '../i18n/LocaleContext';

/**
 * The request path, as the hero illustration: your application sends an authorized request, the API applies it to the
 * key's tenant, and a response comes back. Static, so it needs no interaction to be read. Every step is an ordered list
 * item, so the sequence reads the same to a screen reader as it looks.
 *
 * Each step restates a verified check (server/src/engage/middleware/auth.ts, ingest.ts and v1Routes.ts). The example
 * customer is fictional and the host is a placeholder.
 */
export function RequestPath(): JSX.Element {
  const copy = useCatalog().developers.path;
  return (
    <figure className="dev-path" aria-labelledby="dev-path-caption">
      <p className="dev-label">{copy.label}</p>
      <ol className="dev-path__steps">
        {copy.steps.map((step, index) => (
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
        {copy.caption}
      </figcaption>
    </figure>
  );
}
