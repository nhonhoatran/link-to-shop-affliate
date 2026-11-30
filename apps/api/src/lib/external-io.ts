import type { LookupFn, RequestFn } from '../services/guarded-https';

/** Injection points for outbound calls (Google, link check, public page check); tests replace them, production uses the defaults. */
export interface ExternalIo {
  fetch?: typeof fetch;
  lookup?: LookupFn;
  request?: RequestFn;
  /** Milliseconds since epoch (token cache, JWT times). */
  now?: () => number;
}
