import { buildCollectionSearchText, collectionSlugSchema } from '@under30ss/shared';
import type { Types } from 'mongoose';
import { AppError } from '../../lib/app-error';
import { isDuplicateKey } from '../../lib/mongo-query-helpers';
import { CollectionModel, type CollectionRecord } from '../../models/collection-model';
import { OutfitModel } from '../../models/outfit-model';
import type { CollectionSheetSourceDoc } from '../../models/sheet-source-schema';
import { addOutfitsToCollection, removeOutfitFromCollection } from '../collection-membership-service';
import { collectionKeyOf } from './sheet-collection-rows';
import type { CollectionPlan } from './sheet-collection-plan';

const SLUG_ATTEMPTS = 6;

export type WriteResult = 'written' | 'conflict';

const pickSlug = async (base: string): Promise<string> => {
  for (let attempt = 1; attempt <= SLUG_ATTEMPTS; attempt += 1) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    if (collectionSlugSchema.safeParse(candidate).success && !(await CollectionModel.exists({ slug: candidate }))) return candidate;
  }
  return `${base.slice(0, 70)}-${Date.now().toString(36)}`;
};

const sheetSourceOf = (plan: CollectionPlan, now: Date, memberOutfitIds: Types.ObjectId[]): CollectionSheetSourceDoc => ({
  key: collectionKeyOf(plan.row.code),
  lastSeenAt: now,
  ...(plan.next.cover ? { cover: plan.next.cover } : {}),
  pagePath: plan.row.pagePath,
  memberOutfitIds,
});

/**
 * Adds and removes memberships through the shared membership service (no `updatedAt` bump). Returns the member ids
 * that really ended up attached: an add that fails (an outfit reached its limit meanwhile) is retried next run.
 */
export const syncMemberships = async (
  collectionId: Types.ObjectId,
  plan: CollectionPlan,
): Promise<{ memberIds: Types.ObjectId[]; failedAdd: boolean }> => {
  const id = String(collectionId);
  for (const outfitId of plan.toRemove) await removeOutfitFromCollection(id, String(outfitId));
  if (plan.toAdd.length === 0) return { memberIds: plan.next.memberIds, failedAdd: false };
  try {
    if (await addOutfitsToCollection(id, plan.toAdd.map(String))) return { memberIds: plan.next.memberIds, failedAdd: false };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
  }
  const failed = new Set(plan.toAdd.map(String));
  return { memberIds: plan.next.memberIds.filter((memberId) => !failed.has(String(memberId))), failedAdd: true };
};

export interface CreateResult {
  status: WriteResult;
  id?: Types.ObjectId;
  slug: string;
}

/** The sheet bookkeeping goes in the same insert, so a crash can never leave a keyless duplicate behind. */
export const createCollectionFromPlan = async (plan: CollectionPlan, now: Date): Promise<CreateResult> => {
  const slug = await pickSlug(plan.slug);
  const { name, description, coverImage, status } = plan.next;
  const last = await CollectionModel.findOne().sort({ order: -1 }).select({ order: 1 }).lean<{ order: number }>();
  try {
    const created = await CollectionModel.create({
      slug,
      name,
      status,
      order: (last?.order ?? -1) + 1,
      searchText: buildCollectionSearchText({ name, slug }),
      ...(description ? { description } : {}),
      ...(coverImage ? { coverImage } : {}),
      sheetSource: sheetSourceOf(plan, now, []),
    });
    return { status: 'written', id: created._id, slug };
  } catch (error) {
    if (isDuplicateKey(error)) return { status: 'conflict', slug };
    throw error;
  }
};

export const recordMembers = async (id: Types.ObjectId, memberIds: Types.ObjectId[]): Promise<void> => {
  await CollectionModel.updateOne({ _id: id }, { $set: { 'sheetSource.memberOutfitIds': memberIds } }, { timestamps: false });
};

/** Writes only while the collection is still at the version that was read, so an admin edit made meanwhile is never overwritten. */
export const updateCollectionFromPlan = async (plan: CollectionPlan, memberIds: Types.ObjectId[], now: Date): Promise<WriteResult> => {
  const existing = plan.existing!;
  const { name, description, coverImage, status } = plan.next;
  const unset: Record<string, 1> = {};
  if (!description) unset.description = 1;
  if (!coverImage) unset.coverImage = 1;
  const updated = await CollectionModel.findOneAndUpdate(
    { _id: existing._id, updatedAt: existing.updatedAt },
    {
      $set: {
        name,
        status,
        searchText: buildCollectionSearchText({ name, slug: existing.slug }),
        sheetSource: sheetSourceOf(plan, now, memberIds),
        ...(description ? { description } : {}),
        ...(coverImage ? { coverImage } : {}),
      },
      ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
    },
    { returnDocument: 'after', runValidators: true },
  ).lean<CollectionRecord>();
  return updated ? 'written' : 'conflict';
};

/** Nothing changed on the site: only the Sheet bookkeeping moves (seen time, "Link trang"), and `updatedAt` stays. */
export const touchSeen = async (seen: readonly { id: Types.ObjectId; pagePath: string }[], now: Date): Promise<void> => {
  if (seen.length === 0) return;
  await CollectionModel.bulkWrite(
    seen.map(({ id, pagePath }) => ({
      updateOne: {
        filter: { _id: id, 'sheetSource.key': { $type: 'string' } },
        update: { $set: { 'sheetSource.lastSeenAt': now, 'sheetSource.pagePath': pagePath }, $unset: { 'sheetSource.missingSince': 1 } },
        timestamps: false,
      },
    })),
  );
};

export const hasPublishedMember = async (id: Types.ObjectId): Promise<boolean> =>
  (await OutfitModel.exists({ status: 'published', collectionIds: id })) !== null;

export const demoteToDraft = async (id: Types.ObjectId): Promise<void> => {
  await CollectionModel.updateOne({ _id: id }, { $set: { status: 'draft' } });
};

/** Row gone from the Sheet: remember since when, and take it off the site when `unpublish` is set. */
export const markMissing = async (record: CollectionRecord, unpublish: boolean, now: Date): Promise<WriteResult> => {
  if (!unpublish) {
    if (!record.sheetSource?.missingSince) await CollectionModel.updateOne({ _id: record._id }, { $set: { 'sheetSource.missingSince': now } }, { timestamps: false });
    return 'written';
  }
  const updated = await CollectionModel.findOneAndUpdate(
    { _id: record._id, updatedAt: record.updatedAt },
    { $set: { status: 'draft', 'sheetSource.missingSince': record.sheetSource?.missingSince ?? now } },
  ).lean<CollectionRecord>();
  return updated ? 'written' : 'conflict';
};
