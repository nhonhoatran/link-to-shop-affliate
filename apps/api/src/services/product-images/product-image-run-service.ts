import type { Types } from 'mongoose';
import { PRODUCT_IMAGE_STATUSES, resolveProductImageSettings, type ProductImageRunDto, type ProductImageStatus, type StartedRunResponse } from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import { AppError, conflict } from '../../lib/app-error';
import { ProductImageRunModel, type ProductImageRunDoc } from '../../models/product-image-run-model';
import { SettingsModel, type SettingsDoc } from '../../models/settings-model';
import { errorTag, guardedRenew, isStopping, trackWork } from '../automation/automation-lifecycle';
import { acquireHeldLease, isLeaseHeld, RunAbortedError } from '../automation/job-lease-service';
import { loadGoogleSheetSettings, NOT_CONFIGURED_MESSAGE } from '../google-sheets/google-sheet-settings-service';
import { createGoogleSheetsClient, type GoogleSheetsConfig } from '../google-sheets/google-sheets-client';
import { getUploadMaxMb } from '../settings-service';
import { DriveFolderNotSharedError, listDriveFolder } from '../sheet-sync/sheet-drive-folder';
import { DriveAccessError, driveFileUrl, driveFolderUrl, type DriveClient, type DriveFile } from './google-drive-client';
import { NOT_CONNECTED_MESSAGE, openConnectedDrive, type ConnectedDrive } from './product-image-drive-connection';
import { readProductImageRows } from './product-image-rows';
import { saveProductImage } from './product-image-save';

type RunCtx = Pick<AppContext, 'env' | 'io'>;
type StoredRun = ProductImageRunDoc & { _id: Types.ObjectId };

const LEASE_NAME = 'product-image-drive';
const LEASE_TTL_MS = 5 * 60_000;
const BYTES_PER_MB = 1024 * 1024;
const INTERRUPTED = 'Lượt chạy bị ngắt giữa chừng (máy chủ dừng hoặc khởi động lại). Bấm chạy lại, ảnh đã lưu sẽ không bị tải trùng';
const FOLDER_NOT_PUBLIC =
  'Không đọc được danh sách ảnh cũ trong thư mục Drive. Mở chia sẻ thư mục thành "Bất kỳ ai có đường liên kết" (Người xem) rồi chạy lại';
const FOLDER_UNREACHABLE = 'Chưa đọc được danh sách ảnh cũ trên Google Drive do lỗi kết nối. Chạy lại sau ít phút';

export const isProductImageRunActive = (): Promise<boolean> => isLeaseHeld(LEASE_NAME);

/**
 * The app's Drive access only covers files it created, so older ones are read from the public folder page.
 * When that page cannot be read the run stops: uploading blindly would create duplicates.
 */
const listExisting = async (ctx: RunCtx, drive: DriveClient, folderId: string): Promise<Map<string, DriveFile[]>> => {
  const [own, shared] = await Promise.all([
    drive.listFolder(folderId),
    listDriveFolder(ctx, folderId).catch((error: unknown) => {
      if (error instanceof DriveFolderNotSharedError) throw new DriveAccessError(FOLDER_NOT_PUBLIC);
      console.error('[product-images] folder listing failed:', errorTag(error));
      throw new AppError(502, 'INTERNAL_ERROR', FOLDER_UNREACHABLE);
    }),
  ]);
  const byId = new Map<string, DriveFile>();
  for (const { id, name, folder } of shared) if (!folder) byId.set(id, { id, name, url: driveFileUrl(id) });
  for (const file of own) byId.set(file.id, file);
  const byName = new Map<string, DriveFile[]>();
  for (const file of byId.values()) byName.set(file.name, [...(byName.get(file.name) ?? []), file]);
  return byName;
};

interface RunInput {
  runId: Types.ObjectId;
  config: GoogleSheetsConfig;
  productRange: string;
  connected: ConnectedDrive;
  renew: () => Promise<void>;
}

const execute = async (ctx: RunCtx, { runId, config, productRange, connected, renew }: RunInput): Promise<void> => {
  const stored = await SettingsModel.findOne({ singleton: 'site' }, { productImages: 1 }).lean<Pick<SettingsDoc, 'productImages'>>();
  const settings = resolveProductImageSettings(stored?.productImages);
  const rows = readProductImageRows(await createGoogleSheetsClient(config, ctx.io).readRange(productRange), settings, productRange);
  await ProductImageRunModel.updateOne({ _id: runId }, { $set: { total: rows.length } });

  const { drive, folderId } = connected;
  const existing = await listExisting(ctx, drive, folderId);
  const maxBytes = (await getUploadMaxMb(ctx.env)) * BYTES_PER_MB;
  const queue = [...rows];
  const failures: unknown[] = [];
  let clean = true;
  const worker = async (): Promise<void> => {
    for (let row = queue.shift(); row && failures.length === 0; row = queue.shift()) {
      try {
        await renew();
        const result = await saveProductImage({ ctx, drive, folderId, settings, maxBytes, existing }, row);
        if (result.status !== 'uploaded' && result.status !== 'exists') clean = false;
        await ProductImageRunModel.updateOne({ _id: runId }, { $push: { results: result } });
      } catch (error) {
        failures.push(error);
      }
    }
  };
  // Workers never reject, so every one has settled (and written its last result) before the run is closed.
  await Promise.all(Array.from({ length: settings.concurrency }, worker));
  if (failures.length > 0) throw failures[0];
  await ProductImageRunModel.updateOne({ _id: runId }, { $set: { status: clean ? 'ok' : 'partial', finishedAt: new Date() } });
};

const failRun = async (runId: Types.ObjectId, connected: ConnectedDrive, error: unknown): Promise<void> => {
  const known = error instanceof AppError || error instanceof RunAbortedError;
  if (!known) console.error('[product-images] run failed:', errorTag(error));
  if (error instanceof DriveAccessError && error.reason === 'reconnect') await connected.markNeedsReconnect();
  await ProductImageRunModel.updateOne(
    { _id: runId },
    { $set: { status: 'failed', finishedAt: new Date(), error: known ? error.message : 'Lượt chạy gặp lỗi, bấm chạy lại để thử lần nữa' } },
  );
};

const failRunning = (filter: { _id?: Types.ObjectId } = {}) =>
  ProductImageRunModel.updateMany({ ...filter, status: 'running' }, { $set: { status: 'failed', finishedAt: new Date(), error: INTERRUPTED } });

/** Answers as soon as the run is recorded; the work goes on in the background. */
export const startProductImageRun = async (ctx: RunCtx, startedBy?: string): Promise<StartedRunResponse> => {
  const { config, productRange } = await loadGoogleSheetSettings();
  if (!config) throw conflict(NOT_CONFIGURED_MESSAGE);
  const connected = await openConnectedDrive(ctx);
  if (!connected) throw conflict(NOT_CONNECTED_MESSAGE);
  const lease = isStopping() ? null : await acquireHeldLease(LEASE_NAME, LEASE_TTL_MS);
  if (!lease) throw conflict('Đang có lượt lưu ảnh khác, chờ lượt đó xong rồi thử lại');

  let runId: Types.ObjectId;
  try {
    // Holding the lease means no other run is alive.
    await failRunning();
    const { folderId, folderName } = connected;
    runId = (await ProductImageRunModel.create({ status: 'running', startedAt: new Date(), folderId, folderName, ...(startedBy ? { startedBy } : {}) }))._id;
  } catch (error) {
    await lease.release();
    throw error;
  }
  void trackWork(
    execute(ctx, { runId, config, productRange, connected, renew: guardedRenew(lease) })
      .catch((error: unknown) => failRun(runId, connected, error))
      .catch((error: unknown) => console.error('[product-images] run could not be closed:', errorTag(error)))
      .finally(() => lease.release()),
  );
  return { runId: String(runId) };
};

// Rows that need the admin come first.
const DISPLAY_ORDER: readonly ProductImageStatus[] = ['error', 'conflict', 'check', 'uploaded', 'exists'];

const countStatuses = ({ results }: ProductImageRunDoc) =>
  Object.fromEntries(PRODUCT_IMAGE_STATUSES.map((status) => [status, results.filter((result) => result.status === status).length])) as Record<ProductImageStatus, number>;

const toDto = (run: StoredRun): ProductImageRunDto => ({
  id: String(run._id),
  status: run.status,
  startedAt: run.startedAt.toISOString(),
  ...(run.finishedAt ? { finishedAt: run.finishedAt.toISOString() } : {}),
  ...(run.startedBy ? { startedBy: run.startedBy } : {}),
  ...(run.folderId ? { folder: { name: run.folderName ?? run.folderId, url: driveFolderUrl(run.folderId) } } : {}),
  total: run.total,
  done: run.results.length,
  counts: countStatuses(run),
  results: [...run.results].sort(
    (a, b) => DISPLAY_ORDER.indexOf(a.status) - DISPLAY_ORDER.indexOf(b.status) || a.code.localeCompare(b.code, 'vi', { numeric: true }),
  ),
  ...(run.error ? { error: run.error } : {}),
});

const findLatest = () => ProductImageRunModel.findOne().sort({ startedAt: -1, _id: -1 }).lean<StoredRun>();

export const getLatestProductImageRun = async (): Promise<ProductImageRunDto | null> => {
  let run = await findLatest();
  if (run?.status === 'running' && !(await isProductImageRunActive())) {
    await failRunning({ _id: run._id });
    run = await findLatest();
  }
  return run ? toDto(run) : null;
};
