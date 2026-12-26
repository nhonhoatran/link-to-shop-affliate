import { AppError } from '../../lib/app-error';
import type { ExternalIo } from '../../lib/external-io';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
// Reaches only what the admin picks during sign-in and the files this app creates.
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const REQUEST_TIMEOUT_MS = 30_000;
const READ_RETRIES = 2;
const RETRY_DELAY_MS = 500;
/** Google's limit for a multipart upload. */
export const MAX_DRIVE_UPLOAD_BYTES = 5 * 1024 * 1024;

export interface OAuthClient {
  clientId: string;
  clientSecret: string;
}
export interface DriveFile {
  id: string;
  name: string;
  md5?: string;
  url: string;
}

/** Stops a whole run: every other image would fail the same way. */
export class DriveAccessError extends AppError {
  constructor(message: string, public readonly reason: 'reconnect' | 'bad-client' | 'api-disabled' | 'not-writable' | 'other' = 'other') {
    super(502, 'INTERNAL_ERROR', message);
  }
}

export const driveFolderUrl = (id: string): string => `https://drive.google.com/drive/folders/${id}`;
export const driveFileUrl = (id: string): string => `https://drive.google.com/file/d/${id}/view`;

export const buildConnectUrl = (clientId: string, redirectUri: string, state: string): string =>
  `${AUTH_URL}?${new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    trigger_onepick: 'true',
    allow_folder_selection: 'true',
    mimetypes: FOLDER_TYPE,
    state,
  })}`;

const send = async (io: ExternalIo | undefined, url: string, init: RequestInit): Promise<Response> => {
  try {
    return await (io?.fetch ?? fetch)(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch {
    throw new AppError(502, 'INTERNAL_ERROR', 'Không kết nối được Google Drive, thử lại sau ít phút');
  }
};

const requestToken = async (io: ExternalIo | undefined, client: OAuthClient, params: Record<string, string>) => {
  const response = await send(io, TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: client.clientId, client_secret: client.clientSecret, ...params }),
  });
  const body = (await response.json().catch(() => null)) as { access_token?: string; refresh_token?: string; error?: string } | null;
  if (response.ok && body?.access_token) return { accessToken: body.access_token, refreshToken: body.refresh_token };
  if (body?.error === 'invalid_client' || body?.error === 'unauthorized_client') {
    throw new DriveAccessError('Google từ chối Client ID hoặc Client secret. Kiểm tra lại trong Cài đặt', 'bad-client');
  }
  if (body?.error === 'invalid_grant') {
    throw new DriveAccessError('Kết nối Google Drive đã hết hiệu lực. Vào Cài đặt để kết nối lại', 'reconnect');
  }
  throw new DriveAccessError(`Google không cấp quyền truy cập (HTTP ${response.status}), thử lại sau ít phút`);
};

export const exchangeCode = (io: ExternalIo | undefined, client: OAuthClient, code: string, redirectUri: string) =>
  requestToken(io, client, { grant_type: 'authorization_code', code, redirect_uri: redirectUri });

export const refreshAccessToken = async (io: ExternalIo | undefined, client: OAuthClient, refreshToken: string): Promise<string> =>
  (await requestToken(io, client, { grant_type: 'refresh_token', refresh_token: refreshToken })).accessToken;

/** False when Google did not accept it; 400 means the token was no longer valid anyway. */
export const revokeToken = async (io: ExternalIo | undefined, token: string): Promise<boolean> => {
  const response = await send(io, REVOKE_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }),
  });
  return response.ok || response.status === 400;
};

const failure = async (response: Response): Promise<AppError> => {
  const text = await response.text().catch(() => '');
  if (response.status === 401) return new DriveAccessError('Kết nối Google Drive đã hết hiệu lực. Vào Cài đặt để kết nối lại', 'reconnect');
  if (text.includes('storageQuotaExceeded')) return new DriveAccessError('Google Drive đã đầy. Dọn bớt dung lượng rồi chạy lại');
  if (text.includes('accessNotConfigured') || text.includes('SERVICE_DISABLED')) {
    return new DriveAccessError('Chưa bật Google Drive API cho ứng dụng Google. Bật theo hướng dẫn trong Cài đặt rồi thử lại', 'api-disabled');
  }
  if (response.status === 429 || text.includes('ateLimitExceeded')) {
    return new AppError(502, 'INTERNAL_ERROR', 'Google Drive đang giới hạn tốc độ, chạy lại sau ít phút');
  }
  if (response.status === 404 || response.status === 403) {
    return new DriveAccessError('Không ghi được vào thư mục Drive (đã xoá hoặc mất quyền). Vào Cài đặt để chọn lại thư mục', 'not-writable');
  }
  return new AppError(502, 'INTERNAL_ERROR', `Google Drive báo lỗi (HTTP ${response.status}), thử lại sau ít phút`);
};

interface RawFile {
  id: string;
  name: string;
  md5Checksum?: string;
  webViewLink?: string;
}
const toFile = (raw: RawFile): DriveFile => ({
  id: raw.id,
  name: raw.name,
  ...(raw.md5Checksum ? { md5: raw.md5Checksum } : {}),
  url: raw.webViewLink ?? driveFileUrl(raw.id),
});

export const createDriveClient = (io: ExternalIo | undefined, getToken: () => Promise<string>) => {
  const authorize = async () => ({ authorization: `Bearer ${await getToken()}` });

  const read = async <T>(url: string): Promise<T> => {
    for (let attempt = 0; ; attempt += 1) {
      const response = await send(io, url, { headers: await authorize() });
      if (response.ok) return (await response.json()) as T;
      if (attempt >= READ_RETRIES || (response.status !== 429 && response.status < 500)) throw await failure(response);
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * (attempt + 1)));
    }
  };

  return {
    async getFolder(id: string): Promise<{ name: string; writable: boolean }> {
      const folder = await read<{ name: string; mimeType: string; trashed?: boolean; capabilities?: { canAddChildren?: boolean } }>(
        `${FILES_URL}/${id}?${new URLSearchParams({ fields: 'name,mimeType,trashed,capabilities(canAddChildren)', supportsAllDrives: 'true' })}`,
      );
      return { name: folder.name, writable: folder.mimeType === FOLDER_TYPE && !folder.trashed && folder.capabilities?.canAddChildren === true };
    },
    /** Files of the folder this app can see: with the drive.file scope, the ones it created. */
    async listFolder(id: string): Promise<DriveFile[]> {
      const files: DriveFile[] = [];
      let pageToken: string | undefined;
      do {
        const page = await read<{ files?: RawFile[]; nextPageToken?: string }>(
          `${FILES_URL}?${new URLSearchParams({
            q: `'${id}' in parents and trashed=false`,
            fields: 'nextPageToken,files(id,name,md5Checksum,webViewLink)',
            pageSize: '1000',
            supportsAllDrives: 'true',
            includeItemsFromAllDrives: 'true',
            ...(pageToken ? { pageToken } : {}),
          })}`,
        );
        files.push(...(page.files ?? []).map(toFile));
        pageToken = page.nextPageToken;
      } while (pageToken);
      return files;
    },
    /** Not retried: a repeated create would leave two files with the same name. */
    async createJpeg(folderId: string, name: string, data: Buffer): Promise<DriveFile> {
      const form = new FormData();
      form.append('metadata', new Blob([JSON.stringify({ name, parents: [folderId], mimeType: 'image/jpeg' })], { type: 'application/json; charset=UTF-8' }));
      form.append('file', new Blob([new Uint8Array(data)], { type: 'image/jpeg' }));
      const response = await send(io, `${UPLOAD_URL}?uploadType=multipart&supportsAllDrives=true&fields=id,name,md5Checksum,webViewLink`, {
        method: 'POST',
        headers: await authorize(),
        body: form,
      });
      if (!response.ok) throw await failure(response);
      return toFile((await response.json()) as RawFile);
    },
  };
};
export type DriveClient = ReturnType<typeof createDriveClient>;
