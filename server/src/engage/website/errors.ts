/** A refused website-installation request. `code` is a stable machine value; `message` has no secrets. */
export class WebsiteError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409 | 429 | 503,
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}
