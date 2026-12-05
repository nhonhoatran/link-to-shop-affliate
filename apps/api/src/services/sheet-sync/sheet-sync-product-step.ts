import { badRequest } from '../../lib/app-error';
import { importProductSheet } from '../sheet-import/product-sheet-import-service';
import { rowResultsToIssues } from './sheet-sync-issues';
import type { SyncStep } from './sheet-sync-steps';

export const productSyncStep: SyncStep = {
  tab: 'product',
  async run({ ctx, sheet, client, apply }) {
    const result = await importProductSheet(await client.readRange(sheet.productRange), apply, ctx.revalidate);
    // No header or a missing required column: nothing was evaluated, so this is a failed read, not an empty tab.
    if (result.headerRow === 0 || result.missingRequired.length > 0) {
      throw badRequest(`Tab "${sheet.productRange}" không đọc được: ${result.messages.join('; ')}`);
    }
    return { counts: { read: result.rows.length, ...result.summary }, issues: rowResultsToIssues('product', result.rows) };
  },
};
