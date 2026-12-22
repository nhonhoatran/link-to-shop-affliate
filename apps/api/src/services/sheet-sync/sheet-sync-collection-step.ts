import type { Types } from 'mongoose';
import { badRequest } from '../../lib/app-error';
import { CollectionModel, type CollectionRecord } from '../../models/collection-model';
import { OutfitModel } from '../../models/outfit-model';
import { COLLECTION_ALIASES, COLLECTION_OUTFIT_ALIASES, COLLECTION_OUTFIT_REQUIRED, COLLECTION_REQUIRED } from '../sheet-import/sheet-aliases';
import { readSheetTable } from '../sheet-import/sheet-table';
import { applyCollectionPlans } from './sheet-collection-apply';
import { planCollection } from './sheet-collection-plan';
import { collectionKeyOf, parseCollectionTab, parseMembershipTab } from './sheet-collection-rows';
import type { MemberOutfit } from './sheet-collection-rules';
import { mergeIssues } from './sheet-outfit-issues';
import { assertReadable, loadOutfits } from './sheet-outfit-load';
import { sheetKeyOf } from './sheet-outfit-write';
import type { SyncStep } from './sheet-sync-steps';

const loadCollections = async (): Promise<Map<string, CollectionRecord>> => {
  const records = await CollectionModel.find({ 'sheetSource.key': { $type: 'string' } }).lean<CollectionRecord[]>();
  return new Map(records.flatMap((record) => (record.sheetSource ? [[record.sheetSource.key, record] as const] : [])));
};

/** Published outfits per collection id, whoever attached them (sync, admin or desktop import). */
const loadPublishedMembers = async (ids: Types.ObjectId[]): Promise<Map<string, Set<string>>> => {
  const byCollection = new Map<string, Set<string>>();
  if (ids.length === 0) return byCollection;
  const records = await OutfitModel.find({ status: 'published', collectionIds: { $in: ids } })
    .select({ collectionIds: 1 })
    .lean<{ _id: Types.ObjectId; collectionIds: Types.ObjectId[] }[]>();
  for (const record of records) {
    for (const id of record.collectionIds) {
      const members = byCollection.get(String(id)) ?? new Set<string>();
      byCollection.set(String(id), members.add(String(record._id)));
    }
  }
  return byCollection;
};

/** Tabs "3. collection" and "4. collection_outfit" together; runs after the outfit step, whose outfits it points at. */
export const collectionSyncStep: SyncStep = {
  tab: 'collection',
  dependsOn: ['outfit'],
  async run(env) {
    const { sheet, client, settings } = env;
    const collectionTable = readSheetTable(await client.readRange(sheet.collectionRange), COLLECTION_ALIASES, COLLECTION_REQUIRED);
    assertReadable(collectionTable, sheet.collectionRange);
    // A whole blank Trạng thái column is a broken tab, not "unpublish everything"; it is not read at all when every collection is published.
    if (!settings.publishCollectionsOnSync && collectionTable.rows.length > 0 && collectionTable.rows.every((row) => !(collectionTable.cell(row, 'status') ?? '').trim())) {
      throw badRequest(`Tab "${sheet.collectionRange}" không đọc được: cột Trạng thái trống ở mọi dòng — không đồng bộ để tránh gỡ đăng hàng loạt`);
    }
    const memberTable = readSheetTable(await client.readRange(sheet.collectionOutfitRange), COLLECTION_OUTFIT_ALIASES, COLLECTION_OUTFIT_REQUIRED);
    assertReadable(memberTable, sheet.collectionOutfitRange);

    const owned = (await loadOutfits([])).owned;
    const existing = await loadCollections();
    const collections = parseCollectionTab(collectionTable, settings.publishStatusWords, settings.publishCollectionsOnSync);
    const memberships = parseMembershipTab(memberTable, { collectionCodes: collections.presentCodes, outfitExists: (number) => owned.has(sheetKeyOf(number)) });
    const publishedMembers = await loadPublishedMembers([...existing.values()].map((record) => record._id));
    const pendingAdds = new Map<string, number>();

    const plans = collections.rows.map((row) => {
      const rows = memberships.byCollection.get(row.code) ?? [];
      const listed = rows.map((member): MemberOutfit => ({ id: owned.get(sheetKeyOf(member.outfitNumber))!._id, record: owned.get(sheetKeyOf(member.outfitNumber))! }));
      const current = existing.get(collectionKeyOf(row.code));
      return planCollection({
        row,
        existing: current,
        listed,
        publishedMemberIds: (current && publishedMembers.get(String(current._id))) || new Set(),
        pendingAdds,
        // A membership tab without a usable row, or with an unreadable one, may be broken rather than "remove everyone".
        canRemoveMembers: memberships.validRows > 0 && memberships.unreadableRows === 0,
        rowCount: memberships.rowsPerCode.get(row.code) ?? 0,
      });
    });
    const presentKeys = new Set([...collections.presentCodes].map(collectionKeyOf));
    // The same guard as for outfits: a tab with no usable row must not be read as "every collection was deleted".
    const missing = collections.rows.length > 0 ? [...existing].filter(([key]) => !presentKeys.has(key)).map(([, record]) => record) : [];

    const applied = await applyCollectionPlans({ env, plans, missing, missingMayUnpublish: collections.unreadableRows === 0, now: new Date() });
    const issues = mergeIssues([...collections.issues, ...memberships.issues, ...plans.flatMap((plan) => plan.issues), ...applied.issues]);
    const { create, update, unchanged, skip, error } = applied.counts;
    return {
      counts: { read: collectionTable.rows.length, create, update, unchanged, skip, error: error + collections.errorRows + memberships.errorRows },
      issues,
      statusValues: collections.statusValues,
    };
  },
};
