import { getEnv } from '../config/env-config';
import { connectMongo, disconnectMongo } from '../db/mongo-connection';
import { loadDotenv } from '../lib/load-dotenv';
import { createGoogleSheetsClient, getGoogleSheetsConfig } from '../services/google-sheets/google-sheets-client';
import { syncProductsFromGoogle } from '../services/google-sheets/google-sheet-sync-service';
import { createRevalidator } from '../services/revalidate-web-service';

/** Cron entry: applies the product tab of the Google Sheet. Exit code 1 on any failure or row error. */
const main = async (): Promise<number> => {
  loadDotenv();
  const env = getEnv();
  const config = getGoogleSheetsConfig(env);
  if (!config) throw new Error('Google Sheet sync is not configured (GOOGLE_SHEETS_SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY)');

  await connectMongo(env.MONGODB_URI);
  try {
    const result = await syncProductsFromGoogle(createGoogleSheetsClient(config), env, true, createRevalidator(env));
    const { create, update, unchanged, skip, error } = result.summary;
    console.log(`Sheet "${env.GOOGLE_SHEETS_PRODUCT_RANGE}": ${create} created, ${update} updated, ${unchanged} unchanged, ${skip} skipped, ${error} errors; ${result.propagatedOutfits} outfits refreshed`);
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
