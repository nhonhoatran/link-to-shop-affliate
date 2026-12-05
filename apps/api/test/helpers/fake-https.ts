import type dns from 'node:dns';
import { EventEmitter } from 'node:events';
import type { ClientRequest, IncomingMessage } from 'node:http';
import type { RequestOptions } from 'node:https';
import net from 'node:net';
import { Readable } from 'node:stream';
import type { RequestFn } from '../../src/services/remote-image-fetch-service';

export interface FakeResponse {
  status?: number;
  headers?: Record<string, string>;
  chunks?: Buffer[];
  /** Never answers (timeout tests). */
  hang?: boolean;
  /** Fails the request with this socket error code (e.g. ECONNRESET) instead of answering. */
  errorCode?: string;
}

export interface FakeNetwork {
  request: RequestFn;
  lookup: typeof dns.lookup;
  /** "host/path" of every request that reached the connect step. */
  connects: string[];
  userAgents: string[];
  /** Every response handed out, in order (to check that redirect hops were destroyed). */
  responses: IncomingMessage[];
}

/**
 * Network stand-in: `dnsMap` answers lookups, `routes` ("host/path") answer requests. Like Node's socket
 * layer, a request resolves its host through `options.lookup` first, so the SSRF guard is exercised.
 */
export const createFakeNetwork = (dnsMap: Record<string, string[]>, routes: Record<string, FakeResponse>): FakeNetwork => {
  const connects: string[] = [];
  const userAgents: string[] = [];
  const responses: IncomingMessage[] = [];

  const lookup = ((hostname: string, _options: unknown, callback: (...args: unknown[]) => void) => {
    const addresses = dnsMap[hostname];
    if (!addresses) return callback(Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' }));
    return callback(null, addresses.map((address) => ({ address, family: net.isIP(address) })));
  }) as unknown as typeof dns.lookup;

  const respond = (options: RequestOptions, callback: (response: IncomingMessage) => void, req: EventEmitter): void => {
    const key = `${options.hostname}${options.path}`;
    connects.push(key);
    userAgents.push(String((options.headers as Record<string, string>)['User-Agent']));
    const route = routes[key];
    if (!route) return void req.emit('error', new Error(`no route for ${key}`));
    if (route.hang) return;
    if (route.errorCode) return void req.emit('error', Object.assign(new Error(route.errorCode), { code: route.errorCode }));
    const response = Readable.from(route.chunks ?? []) as unknown as IncomingMessage;
    Object.assign(response, { statusCode: route.status ?? 200, headers: route.headers ?? {} });
    responses.push(response);
    callback(response);
  };

  const request: RequestFn = (options, callback) => {
    const req = new EventEmitter() as unknown as ClientRequest;
    Object.assign(req, {
      destroy: () => req,
      end: () => {
        const host = String(options.hostname);
        const connectLookup = options.lookup as unknown as (host: string, opts: object, cb: (error: Error | null, list?: unknown) => void) => void;
        if (net.isIP(host)) return respond(options, callback, req);
        connectLookup(host, { family: 0, all: true }, (error) => (error ? req.emit('error', error) : respond(options, callback, req)));
      },
    });
    return req;
  };

  return { request, lookup, connects, userAgents, responses };
};
