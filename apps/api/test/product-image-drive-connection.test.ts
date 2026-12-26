import { PRODUCT_IMAGE_API_PATHS } from '@under30ss/shared';
import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openSecret, sealSecret } from '../src/lib/secret-box';
import { SettingsModel } from '../src/models/settings-model';
import { openConnectedDrive } from '../src/services/product-images/product-image-drive-connection';
import { adminApiWithIo } from './helpers/app-with-io';
import { CLIENT_ID, CLIENT_SECRET, createFakeGoogleDrive, FOLDER_ID, REFRESH_TOKEN, type FakeGoogleDrive } from './helpers/fake-google-drive';
import { storeSettings } from './helpers/sheet-sync-test-kit';
import { startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let google: FakeGoogleDrive;
let api: Awaited<ReturnType<typeof adminApiWithIo>>;

beforeAll(async () => {
  testApp = await startTestApp();
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await storeSettings(null);
  google = createFakeGoogleDrive();
  api = await adminApiWithIo(testApp, google.io);
});

const beginConnect = async (body: object = { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }): Promise<URL> => {
  const response = await api.post(PRODUCT_IMAGE_API_PATHS.driveConnect, body);
  expect(response.status).toBe(200);
  return new URL(response.body.url);
};
const callback = (params: Record<string, string>) => api.get(`${PRODUCT_IMAGE_API_PATHS.driveCallback}?${new URLSearchParams(params)}`);
const approve = async (extra: Record<string, string> = {}) =>
  callback({ state: (await beginConnect()).searchParams.get('state')!, code: 'auth-code', picked_file_ids: FOLDER_ID, ...extra });
const resultOf = (response: { headers: Record<string, string> }) => new URL(response.headers.location!, 'http://x').searchParams.get('drive');
const readConnection = async () => (await api.get(PRODUCT_IMAGE_API_PATHS.drive)).body;

describe('secret box', () => {
  it('opens only with the same secret and purpose, and refuses a changed value', () => {
    const sealed = sealSecret('secret-one', 'drive', 'token');
    expect(sealed).not.toContain('token');
    expect(openSecret('secret-one', 'drive', sealed)).toBe('token');
    expect(openSecret('secret-two', 'drive', sealed)).toBeUndefined();
    expect(openSecret('secret-one', 'other', sealed)).toBeUndefined();
    expect(openSecret('secret-one', 'drive', `${sealed.slice(0, -2)}AA`)).toBeUndefined();
    expect(openSecret('secret-one', 'drive', 'short')).toBeUndefined();
  });
});

describe('Google Drive connection', () => {
  it('requires an admin session on every route', async () => {
    const agent = supertest(testApp.app);
    const origin = 'http://localhost:8080';
    const responses = await Promise.all([
      agent.get(PRODUCT_IMAGE_API_PATHS.drive),
      agent.get(PRODUCT_IMAGE_API_PATHS.latestRun),
      agent.post(PRODUCT_IMAGE_API_PATHS.runs).set('Origin', origin),
      agent.post(PRODUCT_IMAGE_API_PATHS.driveConnect).set('Origin', origin),
      agent.delete(PRODUCT_IMAGE_API_PATHS.drive).set('Origin', origin),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([401, 401, 401, 401, 401]);
  });

  it('sends the browser to the login page when the session ended at Google', async () => {
    const state = (await beginConnect()).searchParams.get('state')!;
    const response = await supertest(testApp.app).get(`${PRODUCT_IMAGE_API_PATHS.driveCallback}?state=${state}&code=c&picked_file_ids=${FOLDER_ID}`);
    expect(response.status).toBe(303);
    expect(response.headers.location).toBe('/admin/login');
    expect(google.state.tokenBodies).toHaveLength(0);
  });

  it('answers the callback with a page and logs no code when the database fails', async () => {
    const state = (await beginConnect()).searchParams.get('state')!;
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const find = vi.spyOn(SettingsModel, 'findOne').mockImplementationOnce(() => {
      throw new Error('database down');
    });
    expect(resultOf(await callback({ state, code: 'auth-code', picked_file_ids: FOLDER_ID }))).toBe('failed');
    expect(JSON.stringify(log.mock.calls)).not.toContain('auth-code');
    find.mockRestore();
    log.mockRestore();
  });

  it('remembers the other Google app after a failed switch', async () => {
    await approve();
    const other = '999-other.apps.googleusercontent.com';
    const url = await beginConnect({ clientId: other, clientSecret: 'GOCSPX-other-secret' });
    google.state.driveError = { status: 403, reason: 'accessNotConfigured' };
    expect(resultOf(await callback({ state: url.searchParams.get('state')!, code: 'c', picked_file_ids: FOLDER_ID }))).toBe('api-disabled');
    expect(await readConnection()).toMatchObject({ clientId: CLIENT_ID, connected: true, pendingClientId: other });
    google.state.driveError = null;
    const again = await beginConnect({ clientId: other });
    expect(resultOf(await callback({ state: again.searchParams.get('state')!, code: 'c', picked_file_ids: FOLDER_ID }))).toBe('connected');
    expect(await readConnection()).toMatchObject({ clientId: other, pendingClientId: null });
  });

  it('asks Google only for the picked files, offline, with a folder picker', async () => {
    const url = await beginConnect();
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: CLIENT_ID,
      redirect_uri: 'http://localhost:8080/api/admin/product-images/drive/callback',
      scope: 'https://www.googleapis.com/auth/drive.file',
      access_type: 'offline',
      prompt: 'consent',
      trigger_onepick: 'true',
      allow_folder_selection: 'true',
    });
    expect(url.href).not.toContain(CLIENT_SECRET);
  });

  it('stores the sign-in sealed and never returns a secret', async () => {
    const response = await approve();
    expect(response.status).toBe(303);
    expect(response.headers.location).toBe('/admin/settings?tab=google&drive=connected#settings-drive-title');
    const connection = await readConnection();
    expect(connection).toMatchObject({ clientId: CLIENT_ID, hasClientSecret: true, connected: true, needsReconnect: false, folder: { name: 'Ảnh sản phẩm' } });
    const settings = await api.get('/api/admin/settings');
    const stored = JSON.stringify(await SettingsModel.findOne().lean());
    for (const text of [JSON.stringify(connection), settings.text, stored]) {
      expect(text).not.toContain(CLIENT_SECRET);
      expect(text).not.toContain(REFRESH_TOKEN);
    }
    expect(settings.text).not.toContain('refreshToken');
  });

  it('refuses a callback with a wrong, missing or reused state', async () => {
    await beginConnect();
    expect(resultOf(await callback({ state: 'x'.repeat(43), code: 'auth-code', picked_file_ids: FOLDER_ID }))).toBe('expired');
    const state = (await beginConnect()).searchParams.get('state')!;
    const params = { state, code: 'auth-code', picked_file_ids: FOLDER_ID };
    expect(resultOf(await callback(params))).toBe('connected');
    expect(resultOf(await callback(params))).toBe('expired');
    expect(google.state.tokenBodies).toHaveLength(1);
  });

  it('names the reason when the sign-in cannot be used', async () => {
    const state = async () => (await beginConnect()).searchParams.get('state')!;
    expect(resultOf(await callback({ state: await state(), error: 'access_denied' }))).toBe('denied');
    expect(resultOf(await approve({ picked_file_ids: '' }))).toBe('no-folder');
    google.state.folderWritable = false;
    expect(resultOf(await approve())).toBe('not-writable');
    google.state.driveError = { status: 403, reason: 'accessNotConfigured' };
    expect(resultOf(await approve())).toBe('api-disabled');
    google.state.tokenError = 'invalid_client';
    expect(resultOf(await approve())).toBe('bad-client');
    google.state.tokenError = 'invalid_grant';
    expect(resultOf(await approve())).toBe('expired');
    expect(await readConnection()).toMatchObject({ connected: false, folder: null });
  });

  it('keeps the working connection when a new attempt fails', async () => {
    await approve();
    google.state.tokenError = 'invalid_client';
    expect(resultOf(await approve())).toBe('bad-client');
    expect(await readConnection()).toMatchObject({ connected: true });
  });

  it('reuses the saved secret for the same client only', async () => {
    await approve();
    await beginConnect({ clientId: CLIENT_ID });
    const other = await api.post(PRODUCT_IMAGE_API_PATHS.driveConnect, { clientId: '999-other.apps.googleusercontent.com' });
    expect(other.status).toBe(400);
    expect(other.body.error.fields).toHaveProperty('clientSecret');
  });

  it('asks to reconnect when the server secret changed', async () => {
    await approve();
    const env = { ...testApp.ctx.env, SESSION_SECRET: 'another-session-secret-of-32-characters' };
    expect(await openConnectedDrive({ env })).toBeNull();
    const other = await adminApiWithIo(testApp, google.io, { SESSION_SECRET: env.SESSION_SECRET });
    expect((await other.get(PRODUCT_IMAGE_API_PATHS.drive)).body).toMatchObject({ connected: false, needsReconnect: true, hasClientSecret: false });
  });

  it('survives saving the settings page and is forgotten on disconnect', async () => {
    await approve();
    const { siteName, seoTitle, seoDescription } = (await api.get('/api/admin/settings')).body;
    expect((await api.put('/api/admin/settings', { siteName, seoTitle, seoDescription })).status).toBe(200);
    expect(await readConnection()).toMatchObject({ connected: true });

    const response = await api.del(PRODUCT_IMAGE_API_PATHS.drive);
    expect(response.body).toMatchObject({ connected: false, needsReconnect: false, folder: null, hasClientSecret: true, revoked: true });
    expect(google.state.revoked).toEqual([REFRESH_TOKEN]);
    expect(JSON.stringify(await SettingsModel.findOne().lean())).not.toContain('refreshToken');
  });

  it('says when Google could not be told about the disconnect', async () => {
    await approve();
    google.state.revokeStatus = 503;
    expect((await api.del(PRODUCT_IMAGE_API_PATHS.drive)).body).toMatchObject({ connected: false, revoked: false });
  });
});
