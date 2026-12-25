import { buildOutfitSearchText, outfitSlugSchema, slugifyVietnamese } from '@under30ss/shared';
import { isDuplicateKey } from '../../lib/mongo-query-helpers';
import { OutfitModel, type OutfitRecord } from '../../models/outfit-model';
import type { OutfitSheetSourceDoc } from '../../models/sheet-source-schema';
import { assertPublicImageKeys } from '../outfit-service';
import type { OutfitPlan } from './sheet-outfit-plan';

const SLUG_BASE_MAX = 70;
const SLUG_ATTEMPTS = 6;

export const sheetKeyOf = (number: number): string => `sheet:outfit:${number}`;

/** `<title>-<number>`, with `-2`, `-3`… when the slug is taken; set once at creation and never changed by the sync. */
const pickSlug = async (title: string, number: number): Promise<string> => {
  const part = slugifyVietnamese(title).slice(0, SLUG_BASE_MAX).replace(/^-+|-+$/g, '');
  const base = part ? `${part}-${number}` : `outfit-${number}`;
  const root = outfitSlugSchema.safeParse(base).success ? base : `outfit-${number}`;
  for (let attempt = 1; attempt <= SLUG_ATTEMPTS; attempt += 1) {
    const candidate = attempt === 1 ? root : `${root}-${attempt}`;
    if (!(await OutfitModel.exists({ slug: candidate }))) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
};

type WritePlan = Pick<OutfitPlan, 'existing' | 'next'> & {
  row: { number: number };
  html?: { hash: string; document: string; aspectRatio?: number | undefined; scrolls: boolean };
};

const sheetSourceOf = (plan: WritePlan, now: Date): OutfitSheetSourceDoc => ({
  key: sheetKeyOf(plan.row.number),
  lastSeenAt: now,
  ...(plan.html ? { htmlHash: plan.html.hash, hasHtml: true, htmlAspectRatio: plan.html.aspectRatio, ...(plan.html.scrolls ? { htmlScrolls: true } : {}) } : {}),
  ...(plan.next.modelSource ? { modelImage: plan.next.modelSource } : {}),
  items: plan.next.tracked.map(({ productCode, itemId, imageUrl, imageKey }) => ({ productCode, itemId, ...(imageUrl ? { imageUrl } : {}), ...(imageKey ? { imageKey } : {}) })),
});

export type WriteResult = 'written' | 'conflict';

export interface CreateResult {
  status: WriteResult;
  slug: string;
  /** The number is held by another outfit (not a race): retrying next run cannot help. */
  permanent?: boolean;
}

export const createOutfitFromPlan = async (plan: WritePlan, now: Date): Promise<CreateResult> => {
  const { title, status, modelImage, items } = plan.next;
  assertPublicImageKeys(modelImage, items);
  const slug = await pickSlug(title, plan.row.number);
  try {
    await OutfitModel.create({
      slug,
      number: plan.row.number,
      title,
      modelImage,
      status,
      featured: false,
      showArrows: Boolean(plan.html),
      htmlDocument: plan.html?.document,
      collectionIds: [],
      items,
      sheetSource: sheetSourceOf(plan, now),
      searchText: buildOutfitSearchText({ title, items }),
    });
    return { status: 'written', slug };
  } catch (error) {
    // A parallel admin action took the number (or slug) between the check and the insert: try again next run.
    if (isDuplicateKey(error)) {
      const pattern = (error as { keyPattern?: Record<string, unknown> }).keyPattern ?? {};
      return { status: 'conflict', slug, permanent: 'number' in pattern || 'sheetSource.key' in pattern };
    }
    throw error;
  }
};

/** Writes only while the outfit is still at the version that was read, so an admin edit made meanwhile is never overwritten. */
export const updateOutfitFromPlan = async (plan: WritePlan, now: Date): Promise<WriteResult> => {
  const existing = plan.existing!;
  const { title, status, modelImage, items } = plan.next;
  assertPublicImageKeys(modelImage, items);
  const updated = await OutfitModel.findOneAndUpdate(
    { _id: existing._id, updatedAt: existing.updatedAt },
    {
      $set: {
        title,
        ...(plan.html ? { showArrows: true, htmlDocument: plan.html.document } : {}),
        status,
        modelImage,
        items,
        searchText: buildOutfitSearchText({ title, seoDescription: existing.seoDescription, items }),
        sheetSource: sheetSourceOf(plan, now),
        ...(status === 'draft' ? { featured: false } : {}),
      },
    },
    { returnDocument: 'after', runValidators: true },
  ).lean<OutfitRecord>();
  return updated ? 'written' : 'conflict';
};

/** Nothing changed on the site: only the Sheet bookkeeping moves, and `updatedAt` (feed order) stays. */
export const touchSeen = async (ids: readonly OutfitRecord['_id'][], now: Date): Promise<void> => {
  if (ids.length === 0) return;
  await OutfitModel.updateMany(
    // An outfit held back before its adoption is not owned yet: a bare lastSeenAt would leave it with a keyless sheetSource.
    { _id: { $in: ids }, 'sheetSource.key': { $type: 'string' } },
    { $set: { 'sheetSource.lastSeenAt': now }, $unset: { 'sheetSource.missingSince': 1 } },
    { timestamps: false },
  );
};

/** Row gone from the Sheet: remember since when, and take it off the site when `unpublish` is set. */
export const markMissing = async (record: OutfitRecord, unpublish: boolean, now: Date): Promise<WriteResult> => {
  if (!unpublish) {
    if (!record.sheetSource?.missingSince) await OutfitModel.updateOne({ _id: record._id }, { $set: { 'sheetSource.missingSince': now } }, { timestamps: false });
    return 'written';
  }
  const updated = await OutfitModel.findOneAndUpdate(
    { _id: record._id, updatedAt: record.updatedAt },
    { $set: { status: 'draft', featured: false, 'sheetSource.missingSince': record.sheetSource?.missingSince ?? now } },
  ).lean<OutfitRecord>();
  return updated ? 'written' : 'conflict';
};
