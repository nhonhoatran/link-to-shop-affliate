import { createHash } from 'node:crypto';
import { DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE } from '@under30ss/shared';
import type { ExternalIo } from '../../src/lib/external-io';
import { createFakeNetwork, type FakeResponse } from './fake-https';

export const FOLDER_ID = 'imageFolder0123456789';
export const CLIENT_ID = '123-abc.apps.googleusercontent.com';
export const CLIENT_SECRET = 'GOCSPX-test-secret';
export const REFRESH_TOKEN = '1//refresh-token-value';

interface StoredFile {
  id: string;
  name: string;
  data: Buffer;
  /** Created by the app, so the Drive API lists it; every file is on the public page. */
  own: boolean;
}

const json = (body: unknown, status = 200): Response => Response.json(body, { status });
const image = (data: Buffer): FakeResponse => ({ headers: { 'content-type': 'image/jpeg' }, chunks: [data] });

/** Stands in for Google (sign-in, Sheets, Drive API, public Drive pages) and the shop image hosts. */
export const createFakeGoogleDrive = () => {
  const routes: Record<string, FakeResponse> = {};
  const network = createFakeNetwork(
    Object.fromEntries(['drive.google.com', 'media.routine.vn', 'p16.ibyteimg.com'].map((host) => [host, ['93.184.216.34']])),
    routes,
  );
  const files: StoredFile[] = [];
  const state = {
    rows: [] as string[][],
    folderPublic: true,
    folderPageStatus: 200,
    /** Drive reports another checksum than the one of the uploaded bytes. */
    corruptUploads: false,
    folderWritable: true,
    /** Answers instead of the token endpoint. */
    tokenError: null as string | null,
    driveError: null as { status: number; reason: string } | null,
    revokeStatus: 200,
    tokenBodies: [] as URLSearchParams[],
    revoked: [] as string[],
    uploads: 0,
    /** Awaited before every upload. */
    gate: null as Promise<void> | null,
  };

  const publish = (file: StoredFile): void => {
    routes[`drive.google.com/uc?export=download&id=${file.id}`] = image(file.data);
  };
  const addFile = (name: string, data: Buffer, own = false): StoredFile => {
    const file = { id: `file${files.length}0123456789`, name, data, own };
    files.push(file);
    publish(file);
    return file;
  };
  Object.defineProperty(routes, `drive.google.com/embeddedfolderview?id=${FOLDER_ID}`, {
    get: (): FakeResponse => {
      if (!state.folderPublic) return { status: 401 };
      if (state.folderPageStatus !== 200) return { status: state.folderPageStatus };
      const entries = files.map((file) => `<div class="flip-entry"><a href="https://drive.google.com/file/d/${file.id}/view"><div class="flip-entry-title">${file.name}</div></a></div>`);
      return { headers: { 'content-type': 'text/html' }, chunks: [Buffer.from(`<html><body><div class="flip-entries">${entries.join('')}</div></body></html>`)] };
    },
  });

  const toApiFile = ({ id, name, data }: StoredFile) => ({ id, name, md5Checksum: createHash('md5').update(data).digest('hex'), webViewLink: `https://drive.google.com/file/d/${id}/view` });

  const io: ExternalIo = {
    lookup: network.lookup,
    request: network.request,
    fetch: (async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = new URL(String(input));
      if (url.hostname === 'sheets.googleapis.com') return json({ values: state.rows });
      if (url.pathname === '/token') {
        const body = init.body as URLSearchParams;
        state.tokenBodies.push(body);
        if (state.tokenError) return json({ error: state.tokenError }, 400);
        return json({ access_token: 'access-token', ...(body.get('grant_type') === 'authorization_code' ? { refresh_token: REFRESH_TOKEN } : {}) });
      }
      if (url.pathname === '/revoke') {
        state.revoked.push(String((init.body as URLSearchParams).get('token')));
        return json({}, state.revokeStatus);
      }
      if ((init.headers as Record<string, string>).authorization !== 'Bearer access-token') return json({ error: 'unauthorized' }, 401);
      if (state.driveError) return json({ error: { errors: [{ reason: state.driveError.reason }] } }, state.driveError.status);
      if (url.pathname === `/drive/v3/files/${FOLDER_ID}`) {
        return json({ name: 'Ảnh sản phẩm', mimeType: 'application/vnd.google-apps.folder', capabilities: { canAddChildren: state.folderWritable } });
      }
      if (url.pathname === '/drive/v3/files') return json({ files: files.filter(({ own }) => own).map(toApiFile) });
      if (url.pathname === '/upload/drive/v3/files') {
        await state.gate;
        const form = init.body as FormData;
        const metadata = JSON.parse(await (form.get('metadata') as Blob).text()) as { name: string; parents: string[] };
        if (metadata.parents[0] !== FOLDER_ID) return json({}, 404);
        state.uploads += 1;
        const created = toApiFile(addFile(metadata.name, Buffer.from(await (form.get('file') as Blob).arrayBuffer()), true));
        return json(state.corruptUploads ? { ...created, md5Checksum: 'other' } : created);
      }
      throw new Error(`unexpected request ${url.href}`);
    }) as typeof fetch,
  };

  const header = ['Mã SP', 'Tên', 'File hình ảnh sản phẩm google driver', 'Hình ảnh từ link', 'Hình ảnh bổ xung do AI tự tạo'];
  return {
    io,
    state,
    files,
    connects: network.connects,
    addFile,
    /** Serves `data` at `url` and returns the Sheet formula showing it. */
    shopImage: (url: string, data: Buffer): string => {
      routes[url.replace('https://', '')] = image(data);
      return `=IMAGE("${url}")`;
    },
    redirect: (url: string, location: string): string => {
      routes[url.replace('https://', '')] = { status: 302, headers: { location } };
      return `=IMAGE("${url}")`;
    },
    setProducts: (products: [code: string, cell: string][]): void => {
      state.rows = [header, ...products.map(([code, cell]) => [code, 'Áo', 'https://drive.google.com/x', cell, 'https://media.routine.vn/ai.jpg'])];
    },
    productRange: DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE,
  };
};
export type FakeGoogleDrive = ReturnType<typeof createFakeGoogleDrive>;
