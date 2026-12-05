import dns from 'node:dns';
import https, { type RequestOptions } from 'node:https';
import net, { BlockList } from 'node:net';
import type { ClientRequest, IncomingMessage } from 'node:http';

/** Why a guarded request stopped; callers translate this into their own user-facing wording. */
export type GuardedFailure = 'not-https' | 'blocked' | 'connect' | 'not-found' | 'timeout' | 'too-many-redirects' | 'too-large';

export class GuardedHttpError extends Error {
  constructor(public readonly reason: GuardedFailure) {
    super(`guarded https request failed: ${reason}`);
    this.name = 'GuardedHttpError';
  }
}

const blocked = new BlockList();
const V4_RANGES: [string, number][] = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
];
for (const [network, prefix] of V4_RANGES) blocked.addSubnet(network, prefix, 'ipv4');
// ::/96 also covers IPv4-compatible forms such as ::7f00:1; ::ffff:0:0:0/96 is IPv4-translated (SIIT);
// 64:ff9b:1::/48 is local-use NAT64; 2002::/16 6to4; 2001::/32 Teredo; 2001:10::/28 ORCHID; 2001:20::/28 ORCHIDv2.
const V6_RANGES = [
  ['::', 96], ['::ffff:0:0:0', 96], ['100::', 64], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
  ['2001::', 32], ['2001:10::', 28], ['2001:20::', 28], ['2001:db8::', 32], ['2002::', 16], ['64:ff9b::', 96], ['64:ff9b:1::', 48],
] as const;
for (const [network, prefix] of V6_RANGES) {
  blocked.addSubnet(network, prefix, 'ipv6');
}

const MAPPED_DOTTED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;
const MAPPED_HEX = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i;

/** True for loopback, private, link-local, multicast and other non-public addresses (IPv4-mapped IPv6 included). */
export const isBlockedAddress = (address: string): boolean => {
  const family = net.isIP(address);
  if (family === 0) return true;
  if (family === 4) return blocked.check(address, 'ipv4');
  const dotted = MAPPED_DOTTED.exec(address);
  if (dotted) return blocked.check(dotted[1]!, 'ipv4');
  const hex = MAPPED_HEX.exec(address);
  if (hex) {
    const high = parseInt(hex[1]!, 16);
    const low = parseInt(hex[2]!, 16);
    return blocked.check(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`, 'ipv4');
  }
  return blocked.check(address, 'ipv6');
};

export type LookupFn = typeof dns.lookup;
export type RequestFn = (options: RequestOptions, callback: (response: IncomingMessage) => void) => ClientRequest;

export interface GuardedGetOptions {
  timeoutMs: number;
  maxRedirects: number;
  headers: Record<string, string>;
  /** Injection points so tests need no network; defaults are the real DNS and https client. */
  lookup?: LookupFn;
  request?: RequestFn;
}

/**
 * Resolves the name inside the connection itself, so the address that is checked is the address that is
 * used (no DNS rebinding window between a check and the connect).
 */
const createGuardedLookup = (lookup: LookupFn) =>
  ((hostname: string, options: dns.LookupOptions, callback: (...args: unknown[]) => void) => {
    lookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) return callback(error);
      const list = addresses as dns.LookupAddress[];
      if (list.length === 0 || list.some((entry) => isBlockedAddress(entry.address))) {
        return callback(Object.assign(new Error(`blocked address for ${hostname}`), { code: 'EBLOCKED' }));
      }
      return options.all ? callback(null, list) : callback(null, list[0]!.address, list[0]!.family);
    });
  }) as unknown as RequestOptions['lookup'];

const parseTarget = (raw: string, base?: string): URL => {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    throw new GuardedHttpError('not-https');
  }
  if (url.protocol !== 'https:') throw new GuardedHttpError('not-https');
  if (url.username || url.password || (url.port !== '' && url.port !== '443')) throw new GuardedHttpError('blocked');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) !== 0 && isBlockedAddress(host)) throw new GuardedHttpError('blocked');
  return url;
};

/**
 * Reads a response body. Over `maxBytes` it either rejects with `too-large` or, with `truncate`, stops and
 * resolves with what was read so far.
 */
export const readBodyCapped = (response: IncomingMessage, maxBytes: number, truncate = false): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    response.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        response.destroy();
        if (truncate) resolve(Buffer.concat(chunks));
        else reject(new GuardedHttpError('too-large'));
        return;
      }
      chunks.push(chunk);
    });
    response.on('end', () => resolve(Buffer.concat(chunks)));
    response.on('error', () => reject(new GuardedHttpError('connect')));
    response.on('aborted', () => reject(new GuardedHttpError('connect')));
  });

/**
 * GET over https to public addresses only. Every hop (redirects included) is re-validated: https only, default
 * port, no credentials, and the connection itself refuses non-public addresses. `handle` receives the first
 * non-redirect response and its URL; the whole call, handler included, shares one timeout.
 * Throws GuardedHttpError for guard/connection failures; errors thrown by `handle` pass through.
 */
export const guardedGet = async <T>(
  rawUrl: string,
  options: GuardedGetOptions,
  handle: (response: IncomingMessage, url: URL) => Promise<T>,
): Promise<T> => {
  const request: RequestFn = options.request ?? (https.request as RequestFn);
  const lookup = createGuardedLookup(options.lookup ?? dns.lookup);
  let active: ClientRequest | undefined;
  let timer: NodeJS.Timeout | undefined;

  const hop = (url: URL): Promise<{ response: IncomingMessage; req: ClientRequest }> =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          protocol: 'https:', hostname: url.hostname.replace(/^\[|\]$/g, ''), port: 443, path: `${url.pathname}${url.search}`,
          method: 'GET', agent: false, lookup, headers: options.headers,
        },
        (response) => resolve({ response, req }),
      );
      active = req;
      // ENOTFOUND = the name does not exist (EAI_AGAIN, a temporary DNS failure, stays a plain connect error).
      req.on('error', (error: NodeJS.ErrnoException) => reject(new GuardedHttpError(error.code === 'ENOTFOUND' ? 'not-found' : 'connect')));
      req.end();
    });

  const run = async (): Promise<T> => {
    let url = parseTarget(rawUrl);
    for (let redirects = 0; ; redirects += 1) {
      const { response, req } = await hop(url);
      const status = response.statusCode ?? 0;
      const location = response.headers.location;
      if (status >= 300 && status < 400 && location) {
        // Destroy (not just drain) the hop so a hostile server cannot keep streaming a body past the timeout.
        response.destroy();
        req.destroy();
        if (redirects >= options.maxRedirects) throw new GuardedHttpError('too-many-redirects');
        url = parseTarget(location, url.href);
        continue;
      }
      return handle(response, url);
    }
  };

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      active?.destroy();
      reject(new GuardedHttpError('timeout'));
    }, options.timeoutMs);
  });
  try {
    return await Promise.race([run(), timeout]);
  } finally {
    clearTimeout(timer);
    active?.destroy();
  }
};
