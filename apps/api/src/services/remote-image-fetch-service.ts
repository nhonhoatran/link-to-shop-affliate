import { badRequest } from '../lib/app-error';
import { GuardedHttpError, guardedGet, readBodyCapped, type LookupFn, type RequestFn } from './guarded-https';

// The guard moved to guarded-https.ts (shared with the link check); these keep existing imports working.
export { isBlockedAddress } from './guarded-https';
export type { RequestFn } from './guarded-https';

const MAX_REDIRECTS = 3;
const USER_AGENT = 'Under30ssImageFetcher/1.0';

const NOT_HTTPS = 'Link ảnh phải là https';
const FETCH_FAILED = 'Không tải được ảnh từ link này';
const NOT_AN_IMAGE = 'Link không trỏ tới ảnh';
const TOO_LARGE = 'Ảnh vượt dung lượng cho phép';

const urlError = (message: string) => badRequest(message, { url: message });

export interface RemoteFetchOptions {
  timeoutMs: number;
  maxBytes: number;
  maxRedirects?: number;
  /** Injection points so tests need no network; defaults are the real DNS and https client. */
  lookup?: LookupFn;
  request?: RequestFn;
}

const toUrlError = (error: unknown): never => {
  if (!(error instanceof GuardedHttpError)) throw error;
  throw urlError(error.reason === 'not-https' ? NOT_HTTPS : error.reason === 'too-large' ? TOO_LARGE : FETCH_FAILED);
};

/**
 * Downloads an image over https for the admin. Every hop (3 redirects at most) is re-validated and the
 * connection only goes to public addresses. Throws a 400 with a Vietnamese `fields.url` message.
 */
export const fetchRemoteImage = async (rawUrl: string, options: RemoteFetchOptions): Promise<Buffer> => {
  try {
    return await guardedGet(
      rawUrl,
      {
        timeoutMs: options.timeoutMs,
        maxRedirects: options.maxRedirects ?? MAX_REDIRECTS,
        headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' },
        lookup: options.lookup,
        request: options.request,
      },
      async (response) => {
        if (response.statusCode !== 200) {
          response.resume();
          throw urlError(FETCH_FAILED);
        }
        if (!String(response.headers['content-type'] ?? '').toLowerCase().startsWith('image/')) {
          response.destroy();
          throw urlError(NOT_AN_IMAGE);
        }
        if (Number(response.headers['content-length'] ?? 0) > options.maxBytes) {
          response.destroy();
          throw urlError(TOO_LARGE);
        }
        return readBodyCapped(response, options.maxBytes);
      },
    );
  } catch (error) {
    return toUrlError(error);
  }
};
