import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  PRODUCT_IMAGE_API_PATHS,
  type ConnectDriveRequest,
  type DisconnectDriveResponse,
  type DriveConnectionDto,
  type DriveConnectResult,
} from '@under30ss/shared';
import type { Env } from '../../config/env-config';
import type { AppContext } from '../../lib/app-context';
import { badRequest, conflict } from '../../lib/app-error';
import { openSecret, sealSecret } from '../../lib/secret-box';
import { SettingsModel, type SettingsDoc } from '../../models/settings-model';
import { errorTag } from '../automation/automation-lifecycle';
import {
  buildConnectUrl,
  createDriveClient,
  DriveAccessError,
  driveFolderUrl,
  exchangeCode,
  refreshAccessToken,
  revokeToken,
  type DriveClient,
  type OAuthClient,
} from './google-drive-client';

type DriveCtx = Pick<AppContext, 'env' | 'io'>;
type StoredDrive = NonNullable<SettingsDoc['productImageDrive']>;

const PURPOSE = 'product-image-drive';
const DRIVE_ID = /^[A-Za-z0-9_-]{10,}$/;
const SITE = { singleton: 'site' } as const;

export const NOT_CONNECTED_MESSAGE = 'Chưa kết nối Google Drive. Vào Cài đặt > Google Sheet để kết nối';

const seal = (env: Env, value: string): string => sealSecret(env.SESSION_SECRET, PURPOSE, value);
const open = (env: Env, sealed: string | undefined): string | undefined => openSecret(env.SESSION_SECRET, PURPOSE, sealed);

const loadStored = async (): Promise<StoredDrive> =>
  (await SettingsModel.findOne(SITE, { productImageDrive: 1 }).lean<Pick<SettingsDoc, 'productImageDrive'>>())?.productImageDrive ?? {};

const redirectUri = (env: Env): string => `${new URL(env.ALLOWED_ORIGIN.split(',')[0]!.trim()).origin}${PRODUCT_IMAGE_API_PATHS.driveCallback}`;

export const getDriveConnection = async ({ env }: Pick<DriveCtx, 'env'>): Promise<DriveConnectionDto> => {
  const stored = await loadStored();
  const usable = open(env, stored.refreshToken) !== undefined && open(env, stored.clientSecret) !== undefined;
  const needsReconnect = Boolean(stored.refreshToken) && (stored.needsReconnect === true || !usable);
  const client = stored.clientId ? stored : stored.pending;
  const { pending } = stored;
  return {
    clientId: client?.clientId ?? null,
    pendingClientId: pending && pending.clientId !== client?.clientId && open(env, pending.clientSecret) ? pending.clientId : null,
    hasClientSecret: open(env, client?.clientSecret) !== undefined,
    connected: Boolean(stored.refreshToken && stored.folderId) && !needsReconnect,
    needsReconnect,
    folder: stored.folderId ? { name: stored.folderName ?? stored.folderId, url: driveFolderUrl(stored.folderId) } : null,
    redirectUri: redirectUri(env),
  };
};

/** Returns Google's sign-in URL; `state` must come back unchanged in the callback of the same admin session. */
export const beginDriveConnect = async ({ env }: Pick<DriveCtx, 'env'>, input: ConnectDriveRequest): Promise<{ url: string; state: string }> => {
  const stored = await loadStored();
  const saved = [stored, stored.pending].find((client) => client?.clientId === input.clientId && open(env, client.clientSecret));
  const clientSecret = input.clientSecret ? seal(env, input.clientSecret) : saved?.clientSecret;
  if (!clientSecret) throw badRequest('Thiếu Client secret', { clientSecret: 'Dán Client secret của Client ID này' });
  const { matchedCount } = await SettingsModel.updateOne(SITE, { $set: { 'productImageDrive.pending': { clientId: input.clientId, clientSecret } } });
  if (matchedCount === 0) throw conflict('Lưu trang Cài đặt một lần trước khi kết nối Google Drive');
  const state = randomBytes(32).toString('base64url');
  return { url: buildConnectUrl(input.clientId, redirectUri(env), state), state };
};

export interface DriveCallbackQuery {
  code?: string;
  state?: string;
  error?: string;
  pickedFileIds?: string;
}

const sameState = (expected: string | undefined, given: string | undefined): boolean => {
  if (expected === undefined || given === undefined) return false;
  const [a, b] = [Buffer.from(expected), Buffer.from(given)];
  return a.length === b.length && timingSafeEqual(a, b);
};

const findWritableFolder = async (drive: DriveClient, ids: string[]): Promise<{ id: string; name: string } | null> => {
  for (const id of ids) {
    const folder = await drive.getFolder(id);
    if (folder.writable) return { id, name: folder.name };
  }
  return null;
};

const toConnectResult = (error: unknown): DriveConnectResult => {
  if (!(error instanceof DriveAccessError)) return 'failed';
  if (error.reason === 'reconnect') return 'expired';
  return error.reason === 'other' ? 'failed' : error.reason;
};

/** Saves the new sign-in only when all of it works, so a failed attempt never breaks the current connection. */
export const finishDriveConnect = async ({ env, io }: DriveCtx, query: DriveCallbackQuery, expectedState: string | undefined): Promise<DriveConnectResult> => {
  if (!sameState(expectedState, query.state)) return 'expired';
  if (query.error || !query.code) return 'denied';
  const { pending } = await loadStored();
  const clientSecret = open(env, pending?.clientSecret);
  if (!pending || !clientSecret) return 'expired';
  const picked = (query.pickedFileIds ?? '').split(',').filter((id) => DRIVE_ID.test(id));
  if (picked.length === 0) return 'no-folder';
  try {
    const { accessToken, refreshToken } = await exchangeCode(io, { clientId: pending.clientId, clientSecret }, query.code, redirectUri(env));
    if (!refreshToken) return 'failed';
    const folder = await findWritableFolder(createDriveClient(io, async () => accessToken), picked);
    if (!folder) return 'not-writable';
    const next: StoredDrive = {
      clientId: pending.clientId,
      clientSecret: pending.clientSecret,
      refreshToken: seal(env, refreshToken),
      folderId: folder.id,
      folderName: folder.name,
    };
    await SettingsModel.updateOne(SITE, { $set: { productImageDrive: next } });
    return 'connected';
  } catch (error) {
    console.error('[product-images] Drive connect failed:', errorTag(error));
    return toConnectResult(error);
  }
};

/** Keeps the client ID and secret so connecting again needs no typing. */
export const disconnectDrive = async ({ env, io }: DriveCtx): Promise<DisconnectDriveResponse> => {
  const stored = await loadStored();
  const token = open(env, stored.refreshToken);
  const revoked = token ? await revokeToken(io, token).catch(() => false) : !stored.refreshToken;
  await SettingsModel.updateOne(SITE, {
    $unset: {
      'productImageDrive.refreshToken': 1,
      'productImageDrive.folderId': 1,
      'productImageDrive.folderName': 1,
      'productImageDrive.needsReconnect': 1,
      'productImageDrive.pending': 1,
    },
  });
  return { ...(await getDriveConnection({ env })), revoked };
};

// Google access tokens last an hour.
const ACCESS_TOKEN_REUSE_MS = 45 * 60_000;

const createTokenSource = (io: DriveCtx['io'], client: OAuthClient, refreshToken: string): (() => Promise<string>) => {
  let current: { token: Promise<string>; until: number } | undefined;
  return () => {
    const now = io?.now?.() ?? Date.now();
    if (!current || current.until <= now) {
      const token = refreshAccessToken(io, client, refreshToken);
      current = { token, until: now + ACCESS_TOKEN_REUSE_MS };
      token.catch(() => {
        current = undefined;
      });
    }
    return current.token;
  };
};

export interface ConnectedDrive {
  drive: DriveClient;
  folderId: string;
  folderName: string;
  /** Records that Google refused the saved sign-in, unless it was replaced in the meantime. */
  markNeedsReconnect(): Promise<void>;
}

export const openConnectedDrive = async ({ env, io }: DriveCtx): Promise<ConnectedDrive | null> => {
  const stored = await loadStored();
  const clientSecret = open(env, stored.clientSecret);
  const refreshToken = open(env, stored.refreshToken);
  if (!stored.clientId || !stored.folderId || !clientSecret || !refreshToken || stored.needsReconnect) return null;
  return {
    drive: createDriveClient(io, createTokenSource(io, { clientId: stored.clientId, clientSecret }, refreshToken)),
    folderId: stored.folderId,
    folderName: stored.folderName ?? stored.folderId,
    markNeedsReconnect: async () => {
      await SettingsModel.updateOne(
        { ...SITE, 'productImageDrive.refreshToken': stored.refreshToken },
        { $set: { 'productImageDrive.needsReconnect': true } },
      );
    },
  };
};
