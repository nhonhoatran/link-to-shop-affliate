import { collectionSlugSchema, MAX_COLLECTIONS_PER_OUTFIT, slugifyVietnamese, type ImageRef } from '@under30ss/shared';
import type { Types } from 'mongoose';
import type { OutfitRecord } from '../../models/outfit-model';
import { PLACEHOLDER_MODEL_IMAGE } from './sheet-outfit-plan';

const SLUG_BASE_MAX = 70;

/** Last path segment of "Link trang" ("under30ss.vn/mua-dong" -> "mua-dong"), lower-cased; empty when there is none. */
export const pathSlug = (pagePath: string): string => {
  const path = pagePath.trim().replace(/^[a-z]+:\/\//i, '').split(/[?#]/)[0] ?? '';
  const segments = path.split('/').filter(Boolean);
  if (segments[0]?.includes('.')) segments.shift();
  return segments[segments.length - 1]?.toLowerCase() ?? '';
};

/** Slugified last path segment, so "Mùa-Đông" and "mua-dong" name the same page. */
export const wantedSlug = (pagePath: string): string => slugifyVietnamese(pathSlug(pagePath));

/** Slug wanted at creation: the page path when it makes a valid slug, else the slugified name, else the code. */
export const slugBaseFor = (row: { pagePath: string; name: string; code: string }): string => {
  const fromPath = wantedSlug(row.pagePath);
  if (collectionSlugSchema.safeParse(fromPath).success) return fromPath;
  const fromName = slugifyVietnamese(row.name).slice(0, SLUG_BASE_MAX).replace(/^-+|-+$/g, '');
  if (collectionSlugSchema.safeParse(fromName).success) return fromName;
  return `collection-${row.code.toLowerCase()}`;
};

export interface MemberOutfit {
  id: Types.ObjectId;
  record: OutfitRecord;
}

export interface MemberDelta {
  /** Sheet-listed outfits that end up attached (already there, or added now). */
  members: MemberOutfit[];
  toAdd: MemberOutfit[];
  /** Outfits the sync attached earlier that the Sheet no longer lists. */
  toRemove: Types.ObjectId[];
  /** Outfits that cannot take one more collection. */
  full: MemberOutfit[];
}

export const isAttached = (record: OutfitRecord, collectionId?: Types.ObjectId): boolean =>
  Boolean(collectionId && record.collectionIds?.some((id) => id.equals(collectionId)));

/**
 * `pendingAdds` counts adds already planned for other collections this run (by outfit id), so an outfit listed in
 * many collections is never planned past its limit from one stale snapshot.
 */
export const memberDelta = (
  listed: readonly MemberOutfit[],
  previous: readonly Types.ObjectId[],
  collectionId: Types.ObjectId | undefined,
  canRemove: boolean,
  pendingAdds: Map<string, number> = new Map(),
): MemberDelta => {
  const listedIds = new Set(listed.map((member) => String(member.id)));
  const toRemove = canRemove ? previous.filter((id) => !listedIds.has(String(id))) : [];
  const members: MemberOutfit[] = [];
  const toAdd: MemberOutfit[] = [];
  const full: MemberOutfit[] = [];
  for (const member of listed) {
    const id = String(member.id);
    const pending = pendingAdds.get(id) ?? 0;
    if (isAttached(member.record, collectionId)) members.push(member);
    else if ((member.record.collectionIds?.length ?? 0) + pending >= MAX_COLLECTIONS_PER_OUTFIT) full.push(member);
    else {
      members.push(member);
      toAdd.push(member);
      pendingAdds.set(id, pending + 1);
    }
  }
  return { members, toAdd, toRemove, full };
};

export interface CoverChoice {
  outfitKey: string;
  image: ImageRef;
}

/** Model image of the first listed outfit that has a real one (the placeholder does not count). */
export const pickCover = (listed: readonly MemberOutfit[]): CoverChoice | undefined => {
  for (const { record } of listed) {
    const image = record.modelImage;
    if (image && image.key !== PLACEHOLDER_MODEL_IMAGE.key && record.sheetSource?.key) {
      return { outfitKey: record.sheetSource.key, image: { key: image.key, width: image.width, height: image.height } };
    }
  }
  return undefined;
};

/**
 * The sync replaces a cover only while it is still the one it wrote itself; a cover chosen by hand stays.
 * Returns the cover to store and whether it is the sync's own.
 */
export const resolveCover = (
  current: ImageRef | undefined,
  written: { outfitKey: string; imageKey: string } | undefined,
  picked: CoverChoice | undefined,
): { image?: ImageRef; synced?: { outfitKey: string; imageKey: string } } => {
  const ownsCurrent = Boolean(current && written && current.key === written.imageKey);
  if (current && !ownsCurrent) return { image: current, ...(written ? { synced: written } : {}) };
  if (picked) return { image: picked.image, synced: { outfitKey: picked.outfitKey, imageKey: picked.image.key } };
  return { ...(current ? { image: current } : {}), ...(written ? { synced: written } : {}) };
};
