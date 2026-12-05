import type { SheetSyncSettings, SyncRunIssueDto, SyncStatusValueDto, SyncTab, SyncTabCounts } from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import type { GoogleSheetSettings } from '../google-sheets/google-sheet-settings-service';
import type { GoogleSheetsClient } from '../google-sheets/google-sheets-client';
import type { UnpublishBudget } from './sheet-unpublish-budget';
import { collectionSyncStep } from './sheet-sync-collection-step';
import { outfitSyncStep } from './sheet-sync-outfit-step';
import { productSyncStep } from './sheet-sync-product-step';

export interface SyncStepEnv {
  ctx: Pick<AppContext, 'env' | 'io' | 'storage' | 'revalidate'>;
  settings: SheetSyncSettings;
  sheet: GoogleSheetSettings;
  client: Pick<GoogleSheetsClient, 'readRange'>;
  apply: boolean;
  /** Shared by all steps: reserve before taking a page off the site; a refused reservation means "unpublish nothing this step". */
  unpublishBudget: UnpublishBudget;
  /** Extends the lease between heavy operations; throws RunAbortedError when the run must stop. */
  renew?: () => Promise<void>;
}

export interface SyncStepOutcome {
  counts: SyncTabCounts;
  /** Every issue found; the run record keeps the first MAX_SYNC_RUN_ISSUES, alerts use them all. */
  issues: SyncRunIssueDto[];
  statusValues?: SyncStatusValueDto[];
  images?: { fetched: number; pending: number };
}

export interface SyncStep {
  tab: SyncTab;
  /** Skipped when any of these tabs could not be read this run. */
  dependsOn?: SyncTab[];
  /** Throws (with a message fit for the admin) when the tab cannot be read; a thrown step never closes its alerts. */
  run(env: SyncStepEnv): Promise<SyncStepOutcome>;
}

/** Processing order of the Sheet tabs; each phase registers its step here. */
export const SHEET_SYNC_STEPS: SyncStep[] = [productSyncStep, outfitSyncStep, collectionSyncStep];
