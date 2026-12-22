/**
 * A destination answered with a failure status. It carries the number and
 * nothing else, because the route logs it: a reply's text could repeat what
 * the visitor typed.
 */
export class SinkHttpError extends Error {
  constructor(readonly status: number) {
    super(`The enquiry destination answered HTTP ${status}.`);
    this.name = "SinkHttpError";
  }
}
