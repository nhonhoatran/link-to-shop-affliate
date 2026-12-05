import { SYNC_TABS, sheetEditUrl, type SheetLinksDto, type SheetTabLinkDto, type SyncTab } from '@under30ss/shared';
import { SheetSyncRunModel, type SheetSyncRunDoc } from '../../models/sheet-sync-run-model';
import { errorTag } from '../automation/automation-lifecycle';
import { loadGoogleSheetSettings, type GoogleSheetSettings } from '../google-sheets/google-sheet-settings-service';
import { tabTitleOfRange, type GoogleSheetsClient } from '../google-sheets/google-sheets-client';

type StoredSheetLinks = NonNullable<SheetSyncRunDoc['sheetLinks']>;

const RANGE_OF: Record<SyncTab, 'productRange' | 'outfitRange' | 'mappingRange' | 'collectionRange' | 'collectionOutfitRange'> = {
  product: 'productRange',
  outfit: 'outfitRange',
  outfitProduct: 'mappingRange',
  collection: 'collectionRange',
  collectionOutfit: 'collectionOutfitRange',
};

/** One metadata request per run. Links are a convenience, so a failure is logged and the run goes on without them. */
export const captureSheetTabLinks = async (client: Pick<GoogleSheetsClient, 'readTabIds'>, sheet: GoogleSheetSettings): Promise<StoredSheetLinks | null> => {
  if (!sheet.config) return null;
  try {
    const ids = await client.readTabIds();
    const tabs = SYNC_TABS.flatMap((tab): SheetTabLinkDto[] => {
      const gid = ids.get(tabTitleOfRange(sheet[RANGE_OF[tab]]));
      return gid === undefined ? [] : [{ tab, gid }];
    });
    return tabs.length > 0 ? { spreadsheetId: sheet.config.spreadsheetId, tabs } : null;
  } catch (error) {
    console.warn('[sheet-sync] tab ids not read, Sheet links omitted:', errorTag(error));
    return null;
  }
};

/** Tab links from the latest sync that read them from the Sheet configured now. */
export const loadSheetLinks = async (): Promise<SheetLinksDto | null> => {
  const spreadsheetId = (await loadGoogleSheetSettings()).config?.spreadsheetId;
  if (!spreadsheetId) return null;
  const run = await SheetSyncRunModel.findOne({ kind: 'sync', 'sheetLinks.spreadsheetId': spreadsheetId }, { sheetLinks: 1 })
    .sort({ startedAt: -1 })
    .lean<Pick<SheetSyncRunDoc, 'sheetLinks'>>();
  return run?.sheetLinks ? { editUrl: sheetEditUrl(spreadsheetId), tabs: run.sheetLinks.tabs } : null;
};
