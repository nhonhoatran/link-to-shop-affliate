import { collectionInputSchema, type CollectionInput, type ImageRef, type OutfitStatus, type SyncRunIssueDto } from '@under30ss/shared';
import type { Types } from 'mongoose';
import type { CollectionRecord } from '../../models/collection-model';
import { rowError, rowWarning } from './sheet-outfit-issues';
import { countMismatch, type CollectionRow } from './sheet-collection-rows';
import { memberDelta, pickCover, resolveCover, slugBaseFor, wantedSlug, type MemberOutfit } from './sheet-collection-rules';

export interface CollectionPlan {
  row: CollectionRow;
  existing?: CollectionRecord;
  /** Existing slug, or the wanted slug of a new collection (the write adds a suffix when it is taken). */
  slug: string;
  next: {
    name: string;
    description?: string;
    status: OutfitStatus;
    coverImage?: ImageRef;
    cover?: { outfitKey: string; imageKey: string };
    memberIds: Types.ObjectId[];
  };
  toAdd: Types.ObjectId[];
  toRemove: Types.ObjectId[];
  /** The Sheet wants a published collection back to draft. */
  unpublish: boolean;
  /** Status kept as it is this run because the unpublish budget refused. */
  held: boolean;
  failed: boolean;
  issues: SyncRunIssueDto[];
}

export interface CollectionPlanInput {
  row: CollectionRow;
  existing?: CollectionRecord;
  /** Outfits listed for this collection in the Sheet, in Sheet order. */
  listed: MemberOutfit[];
  /** Published outfits attached to the existing collection right now, by id, whoever attached them. */
  publishedMemberIds: ReadonlySet<string>;
  /** Adds planned by earlier collections this run, shared across plans (see memberDelta). */
  pendingAdds: Map<string, number>;
  canRemoveMembers: boolean;
  /** Rows listed in the membership tab for this collection, for the "Số outfit" cross-check. */
  rowCount: number;
}

const sameIds = (a: readonly Types.ObjectId[], b: readonly Types.ObjectId[]): boolean => {
  const left = a.map(String).sort();
  const right = b.map(String).sort();
  return left.length === right.length && left.every((id, index) => id === right[index]);
};

/** Whether writing this plan would change the stored collection (Sheet bookkeeping alone goes through touchSeen). */
export const planDiffers = (plan: CollectionPlan): boolean => {
  const { existing, next } = plan;
  const source = existing?.sheetSource;
  if (!existing || !source) return true;
  return (
    next.name !== existing.name ||
    (next.description ?? '') !== (existing.description ?? '') ||
    next.status !== existing.status ||
    next.coverImage?.key !== existing.coverImage?.key ||
    next.cover?.imageKey !== source.cover?.imageKey ||
    next.cover?.outfitKey !== source.cover?.outfitKey ||
    plan.toAdd.length > 0 ||
    plan.toRemove.length > 0 ||
    !sameIds(next.memberIds, source.memberOutfitIds ?? [])
  );
};

/** Warning while the Sheet's "Link trang" does not point at the live slug (changed later, or suffixed at creation). */
export const slugMismatch = (row: CollectionRow, slug: string): SyncRunIssueDto[] => {
  const wanted = wantedSlug(row.pagePath);
  return wanted && wanted !== slug
    ? [rowWarning('collection', row.row, row.code, `Link trang "${row.pagePath}" khác đường dẫn hiện tại "${slug}" — slug giữ nguyên "${slug}" để không gãy link`)]
    : [];
};

export const planCollection = ({ row, existing, listed, publishedMemberIds, pendingAdds, canRemoveMembers, rowCount }: CollectionPlanInput): CollectionPlan => {
  const issues: SyncRunIssueDto[] = [...countMismatch(row, rowCount)];
  const source = existing?.sheetSource;
  const slug = existing?.slug ?? slugBaseFor({ ...row, name: row.name || row.code });
  const plan: CollectionPlan = {
    row,
    ...(existing ? { existing } : {}),
    slug,
    next: { name: row.name || existing?.name || '', status: 'draft', memberIds: [] },
    toAdd: [],
    toRemove: [],
    unpublish: false,
    held: false,
    failed: false,
    issues,
  };
  const fail = (message: string): CollectionPlan => {
    plan.failed = true;
    issues.push(rowError('collection', row.row, row.code, message));
    return plan;
  };
  if (!plan.next.name) return fail('Thiếu tên collection (cần để tạo collection mới)');
  if (existing && !row.name) issues.push(rowWarning('collection', row.row, row.code, 'Tên collection trống — giữ tên hiện tại'));
  if (row.description) plan.next.description = row.description;

  const delta = memberDelta(listed, source?.memberOutfitIds ?? [], existing?._id, canRemoveMembers, pendingAdds);
  for (const { record } of delta.full) {
    issues.push(rowWarning('collection', row.row, row.code, `Outfit #${record.number ?? '?'} đã thuộc tối đa số collection cho phép — chưa thêm vào ${row.code}`));
  }
  const listedIds = new Set(listed.map((member) => String(member.id)));
  const removed = new Set(delta.toRemove.map(String));
  const kept = canRemoveMembers ? [] : (source?.memberOutfitIds ?? []).filter((id) => !listedIds.has(String(id)));
  plan.toAdd = delta.toAdd.map((member) => member.id);
  plan.toRemove = delta.toRemove;
  // Only outfits the sync attached itself are recorded: one attached by hand earlier stays when the Sheet drops it.
  const previousIds = new Set((source?.memberOutfitIds ?? []).map(String));
  const added = new Set(plan.toAdd.map(String));
  const owned = delta.members.filter((member) => previousIds.has(String(member.id)) || added.has(String(member.id)));
  plan.next.memberIds = [...owned.map((member) => member.id), ...kept];

  const cover = resolveCover(existing?.coverImage, source?.cover, pickCover(delta.members));
  if (cover.image) plan.next.coverImage = cover.image;
  if (cover.synced) plan.next.cover = cover.synced;

  // The public page lists every published outfit attached to the collection, hand-attached ones included.
  const published = new Set([...publishedMemberIds].filter((id) => !removed.has(id)));
  for (const { id, record } of delta.members) if (record.status === 'published') published.add(String(id));
  const missing = [...(plan.next.coverImage ? [] : ['ảnh bìa (outfit đầu tiên chưa có ảnh mẫu)']), ...(published.size > 0 ? [] : ['outfit nào đã đăng'])];
  if (row.wantsPublished && missing.length === 0) plan.next.status = 'published';
  else if (row.wantsPublished) issues.push(rowWarning('collection', row.row, row.code, `Muốn đăng nhưng chưa đăng được: chưa có ${missing.join(' và chưa có ')}`));
  plan.unpublish = existing?.status === 'published' && plan.next.status === 'draft';

  if (existing) issues.push(...slugMismatch(row, slug));

  const input: CollectionInput = {
    slug,
    name: plan.next.name,
    status: plan.next.status,
    ...(plan.next.description ? { description: plan.next.description } : {}),
    ...(plan.next.coverImage ? { coverImage: plan.next.coverImage } : {}),
  };
  const checked = collectionInputSchema.safeParse(input);
  if (!checked.success) return fail(`Dữ liệu collection không hợp lệ: ${checked.error.issues.map((issue) => `${issue.path.join('.') || 'collection'}: ${issue.message}`).join('; ')}`);
  return plan;
};
