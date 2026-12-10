import { readFileSync, writeFileSync, mkdirSync, openSync, closeSync, unlinkSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { envSchema, EnvConfigError } from '../config/env-config';
import { loadDotenv } from '../lib/load-dotenv';
import { createGoogleSheetsClient, getGoogleSheetsConfig, type GoogleSheetsConfig } from '../services/google-sheets/google-service-account-client';
import { normalizeAffiliateWithAi } from '../services/affiliate-metrics/affiliate-ai-normalizer';
import { refreshAffiliateSheet } from '../services/affiliate-metrics/affiliate-sheet-refresh-service';

// This CLI needs neither a database nor object storage credentials.
const cliEnvSchema = envSchema.pick({
  GOOGLE_SHEETS_SPREADSHEET_ID: true, GOOGLE_SERVICE_ACCOUNT_JSON_PATH: true,
  GOOGLE_SERVICE_ACCOUNT_EMAIL: true, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: true,
  AFFILIATE_AI_PROVIDER: true, AFFILIATE_AI_BASE_URL: true, AFFILIATE_AI_API_KEY: true, AFFILIATE_AI_MODEL: true,
});

const configFromJson = (path: string, spreadsheetId: string): GoogleSheetsConfig => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  } catch {
    throw new Error(`Không đọc được JSON tài khoản dịch vụ: ${path}`);
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('JSON tài khoản dịch vụ không hợp lệ');
  const record = parsed as Record<string, unknown>;
  if (record.type !== 'service_account' || typeof record.client_email !== 'string' || typeof record.private_key !== 'string' || !record.client_email || !record.private_key) {
    throw new Error('JSON tài khoản dịch vụ thiếu type, client_email hoặc private_key');
  }
  return { spreadsheetId, serviceAccountEmail: record.client_email, privateKey: record.private_key };
};

const acquireLock = (spreadsheetId: string): { release: () => void } => {
  const id = createHash('sha256').update(spreadsheetId).digest('hex').slice(0, 16);
  const lockPath = resolve(tmpdir(), `under30ss-affiliate-metrics-${id}.lock`);
  const token = randomUUID();
  let descriptor: number;
  try {
    descriptor = openSync(lockPath, 'wx');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new Error('Không tạo được khóa đồng bộ trong thư mục tạm.', { cause: error });
    // Serialize recovery so two schedulers cannot both remove a stale lock.
    const recoveryPath = `${lockPath}.recovery`;
    let recovery: number;
    try { recovery = openSync(recoveryPath, 'wx'); } catch (recoveryError) { throw new Error(`Khóa đồng bộ đang được kiểm tra: ${lockPath}`, { cause: recoveryError }); }
    try {
      const previous = JSON.parse(readFileSync(lockPath, 'utf8')) as { pid?: unknown };
      if (typeof previous.pid !== 'number' || !Number.isSafeInteger(previous.pid) || previous.pid <= 0) throw new Error('Invalid lock', { cause: error });
      let alive = true;
      try { process.kill(previous.pid, 0); } catch (probe) { if ((probe as NodeJS.ErrnoException).code === 'ESRCH') alive = false; }
      if (alive) throw new Error('Active lock', { cause: error });
      unlinkSync(lockPath);
      descriptor = openSync(lockPath, 'wx');
    } catch {
      throw new Error(`Một lần đồng bộ khác đang chạy hoặc khóa cần kiểm tra: ${lockPath}`);
    } finally {
      closeSync(recovery);
      unlinkSync(recoveryPath);
    }
  }
  writeFileSync(descriptor, JSON.stringify({ pid: process.pid, token, startedAt: new Date().toISOString() }));
  let released = false;
  return { release: () => {
    if (released) return;
    released = true;
    closeSync(descriptor);
    try {
      const owner = JSON.parse(readFileSync(lockPath, 'utf8')) as { token?: unknown };
      if (owner.token === token) unlinkSync(lockPath);
    } catch { /* A removed lock must not hide the actual sync result. */ }
  } };
};

const main = async (): Promise<number> => {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log('pnpm --filter @under30ss/api sheet:sync-affiliate-metrics [--apply]\nMặc định chạy thử. --apply ghi Giá (đ), Đã bán, Tồn kho và xác minh lại.');
    return 0;
  }
  if (args.some((arg) => arg !== '--apply')) throw new Error('Tham số không hợp lệ. Dùng --help hoặc --apply.');
  loadDotenv();
  const parsed = cliEnvSchema.safeParse(process.env);
  if (!parsed.success) throw new EnvConfigError(parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));
  const env = parsed.data;
  if (!env.GOOGLE_SHEETS_SPREADSHEET_ID) throw new Error('Thiếu GOOGLE_SHEETS_SPREADSHEET_ID.');
  if (Boolean(env.AFFILIATE_AI_API_KEY) !== Boolean(env.AFFILIATE_AI_MODEL)) throw new Error('Cần cấu hình đồng thời AFFILIATE_AI_API_KEY và AFFILIATE_AI_MODEL, hoặc bỏ cả hai.');
  const apply = args.includes('--apply');
  const config = env.GOOGLE_SERVICE_ACCOUNT_JSON_PATH
    ? configFromJson(env.GOOGLE_SERVICE_ACCOUNT_JSON_PATH, env.GOOGLE_SHEETS_SPREADSHEET_ID)
    : getGoogleSheetsConfig(env);
  if (!config) throw new Error('Thiếu GOOGLE_SERVICE_ACCOUNT_JSON_PATH hoặc cặp GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.');

  const lock = acquireLock(config.spreadsheetId);
  const onInterrupt = (): void => { lock.release(); process.exit(130); };
  process.once('SIGINT', onInterrupt);
  process.once('SIGTERM', onInterrupt);
  process.once('exit', lock.release);
  const reportRoot = process.env.AFFILIATE_METRICS_REPORT_DIR?.trim() || resolve(__dirname, '../../../../test-results/affiliate-metrics');
  const runDirectory = resolve(reportRoot, `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`);
  const save = (name: string, value: unknown): string => {
    const path = resolve(runDirectory, name);
    writeFileSync(path, JSON.stringify(value, null, 2), 'utf8');
    return path;
  };
  try {
    mkdirSync(runDirectory, { recursive: true });
    const google = createGoogleSheetsClient(config);
    const initial = await google.readFirstSheet();
    const snapshotPath = save('before.json', { spreadsheetId: config.spreadsheetId, capturedAt: new Date().toISOString(), ...initial });
    const client = { ...google, writeValues: async (data: Parameters<typeof google.writeValues>[0]): Promise<void> => {
      save('writes.json', data); // Written before the API request, even if the response is lost.
      await google.writeValues(data);
    } };
    const report = await refreshAffiliateSheet(client, initial, apply, {}, config.spreadsheetId);
    if (env.AFFILIATE_AI_API_KEY && env.AFFILIATE_AI_MODEL) {
      const pending = report.rows.filter((row) => row.metrics);
      for (let index = 0; index < pending.length; index += 3) {
        await Promise.all(pending.slice(index, index + 3).map(async (row) => { row.ai = await normalizeAffiliateWithAi(row.metrics!, env); }));
      }
    }
    report.completedAt = new Date().toISOString();
    const reportPath = save('report.json', report);
    const failedRows = report.rows.filter((row) => row.status === 'error' || row.status === 'conflict').length;
    console.log(JSON.stringify({
      applied: apply, sheet: report.sheet, scannedRows: report.rows.length,
      updatedRows: report.rows.filter((row) => row.status === 'updated').length,
      unchangedRows: report.rows.filter((row) => row.status === 'unchanged').length,
      failedRows, writtenCells: report.writtenCells,
      aiAdvisories: report.rows.filter((row) => row.ai?.verified).length,
      aiErrors: report.rows.filter((row) => row.ai && !row.ai.verified).length,
      reportPath, snapshotPath,
    }, null, 2));
    return failedRows > 0 ? 2 : 0;
  } catch (error) {
    save('failure.json', { failedAt: new Date().toISOString(), message: error instanceof Error ? error.message : 'Đồng bộ thất bại' });
    throw error;
  } finally {
    process.off('SIGINT', onInterrupt);
    process.off('SIGTERM', onInterrupt);
    process.off('exit', lock.release);
    lock.release();
  }
};

main().then(
  (code) => { process.exitCode = code; },
  (error: unknown) => { console.error(error instanceof Error ? error.message : 'Đồng bộ thất bại'); process.exitCode = 1; },
);
