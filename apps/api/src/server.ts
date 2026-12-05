import { createApp } from './create-app';
import { getEnv } from './config/env-config';
import { connectMongo, disconnectMongo } from './db/mongo-connection';
import { loadDotenv } from './lib/load-dotenv';
import { getAiRuntime } from './services/ai/ai-job-runtime';
import { startSheetAutomation, stopSheetAutomation } from './services/automation/sheet-automation-scheduler';
import { createDailyJob } from './services/daily/daily-job-service';
import { warmUpDummyHash } from './services/password-service';
import { createRevalidator } from './services/revalidate-web-service';
import { backfillSearchText, formatBackfillSummary } from './services/search-text-backfill-service';
import { createS3Storage } from './storage/s3-client';

const main = async (): Promise<void> => {
  loadDotenv();
  const env = getEnv();
  await connectMongo(env.MONGODB_URI);
  await warmUpDummyHash();

  const ctx = { env, storage: createS3Storage(env), revalidate: createRevalidator(env) };
  const app = createApp(ctx);
  const server = app.listen(env.PORT, () => console.log(`[api] listening on :${env.PORT}`));

  // Not awaited: a failed backfill only leaves search less complete, so it must never block or stop the API.
  backfillSearchText().then(
    (result) => console.log(`[api] ${formatBackfillSummary(result)}`),
    (error: unknown) => console.error('[api] searchText backfill failed:', error instanceof Error ? error.message : error),
  );

  startSheetAutomation(ctx, [createDailyJob(ctx.env)]);

  const ai = getAiRuntime(ctx);
  ai.start().catch((error: unknown) => console.error('[api] AI queue failed to start:', error instanceof Error ? error.name : 'unknown error'));

  const shutdown = (signal: string): void => {
    console.log(`[api] ${signal} received, shutting down`);
    // Let a running sync finish before the database goes away.
    void Promise.all([stopSheetAutomation(), ai.stop()]).then(() =>
      server.close(() => {
        disconnectMongo().finally(() => process.exit(0));
      }),
    );
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
};

main().catch((error: unknown) => {
  console.error('[api] failed to start:', error instanceof Error ? error.message : error);
  process.exit(1);
});
