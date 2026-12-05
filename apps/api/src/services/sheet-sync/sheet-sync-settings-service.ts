import { resolveSheetSyncSettings, type SheetSyncSettings, type SheetSyncSettingsInput } from '@under30ss/shared';
import { SettingsModel, type SettingsDoc } from '../../models/settings-model';

/** Stored values are parsed field by field on every read, so a value that went bad in the DB falls back to its default. */
export const toAdminSheetSync = (stored: SettingsDoc['sheetSync']): SheetSyncSettings => resolveSheetSyncSettings(stored);

/** The whole object is replaced: a field left out of the saved form goes back to its default. */
export const toSheetSyncUpdate = (input: SheetSyncSettingsInput): { set: Record<string, SheetSyncSettingsInput> } => ({
  set: { sheetSync: input },
});

export const loadSheetSyncSettings = async (): Promise<SheetSyncSettings> =>
  toAdminSheetSync((await SettingsModel.findOne({ singleton: 'site' }, { sheetSync: 1 }).lean<Pick<SettingsDoc, 'sheetSync'>>())?.sheetSync);
