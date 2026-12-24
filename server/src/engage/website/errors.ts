/** A refused website-installation request. `code` is a stable machine value; `message` has no secrets. */
export class WebsiteError extends Error {
  constructor(
    readonly status: 400 | 402 | 403 | 404 | 409 | 422 | 429 | 502 | 503,
    message: string,
    readonly code: string,
    /** Codes that say why, for a refusal with more than one cause. Never the refused text. */
    readonly reasons?: string[],
  ) {
    super(message);
  }
}
