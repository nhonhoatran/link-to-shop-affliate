import { getEnv } from '../config/env-config';
import { connectMongo, disconnectMongo } from '../db/mongo-connection';
import { loadDotenv } from '../lib/load-dotenv';
import { getGoogleSyncStatus, syncProductsFromGoogle } from '../services/google-sheets/google-sheet-sync-service';
import { createRevalidator } from '../services/revalidate-web-service';

/** Cron entry: applies the product tab of the Google Sheet set in site settings. Exit code 1 on any failure or row error. */
const main = async (): Promise<number> => {
  loadDotenv();
  const env = getEnv();

  await connectMongo(env.MONGODB_URI);
  try {
    const { productRange } = await getGoogleSyncStatus();
    const result = await syncProductsFromGoogle({ io: {}, revalidate: createRevalidator(env) }, true);
    const { create, update, unchanged, skip, error } = result.summary;
    console.log(`Sheet "${productRange}": ${create} created, ${update} updated, ${unchanged} unchanged, ${skip} skipped, ${error} errors; ${result.propagatedOutfits} outfits refreshed`);
    for (const message of result.messages) console.error(`! ${message}`);
    for (const row of result.rows.filter((entry) => entry.action === 'error')) console.error(`! row ${row.row} (${row.key || '-'}): ${row.messages.join('; ')}`);
    return result.applied && error === 0 ? 0 : 1;
  } finally {
    await disconnectMongo();
  }
};

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
