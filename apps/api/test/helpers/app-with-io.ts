import type { Env } from '../../src/config/env-config';
import { createApp } from '../../src/create-app';
import type { ExternalIo } from '../../src/lib/external-io';
import { adminApi } from './content-api';
import { loggedInAgent, type TestApp } from './test-app';

let counter = 0;

/**
 * A second app on the same database whose outbound network calls are replaced (and optionally some env values);
 * returns a logged-in admin API.
 */
export const adminApiWithIo = async (testApp: TestApp, io: ExternalIo, envOverride: Partial<Env> = {}, email = `io-admin-${++counter}@example.com`) => {
  const app = createApp({ ...testApp.ctx, env: { ...testApp.ctx.env, ...envOverride }, io });
  return adminApi(await loggedInAgent({ ...testApp, app }, email));
};
