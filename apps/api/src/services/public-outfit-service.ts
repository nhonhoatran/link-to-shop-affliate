import type { z } from 'zod';
import {
  toPublicOutfitDto,
  type OutfitSlugsResponse,
  type PublicOutfitCardDto,
  type PublicOutfitDto,
  type PublicOutfitListResponse,
  type publicOutfitCardsQuerySchema,
} from '@under30ss/shared';
import type { Env } from '../config/env-config';
import { searchTextFilter } from '../lib/mongo-query-helpers';
import { isObjectId } from '../lib/object-id';
import { OutfitModel, type OutfitRecord } from '../models/outfit-model';
import { createMediaUrlResolver, toOutfit } from './outfit-mapper';
import { getListingSettings } from './settings-service';

/** Operations data is admin-only and never read for public pages. */
export const PUBLIC_EXCLUDE = { ops: 0 } as const;

const HTML_VERSION_LENGTH = 16;
const htmlVersionOf = (record: Pick<OutfitRecord, 'sheetSource'>) => record.sheetSource?.htmlHash?.slice(0, HTML_VERSION_LENGTH);

const publicPoster = ({ posterImage }: Pick<OutfitRecord, 'posterImage'>, resolveUrl: (key: string) => string) =>
  posterImage
    ? { posterImage: { key: posterImage.key, width: posterImage.width, height: posterImage.height, url: resolveUrl(posterImage.key) } }
    : {};

export const publicOutfit = (record: OutfitRecord, resolveUrl: (key: string) => string): PublicOutfitDto => ({
  ...toPublicOutfitDto(toOutfit(record), resolveUrl),
  ...publicPoster(record, resolveUrl),
  ...(record.sheetSource?.hasHtml
    ? {
        hasHtml: true,
        htmlAspectRatio: record.sheetSource.htmlAspectRatio,
        htmlScrolls: record.sheetSource.htmlScrolls,
        htmlVersion: htmlVersionOf(record),
      }
    : {}),
});

export const getPublishedHtml = async (slug: string): Promise<{ html?: string | undefined; version?: string | undefined }> => {
  const record = await OutfitModel.findOne({ slug, status: 'published', 'sheetSource.hasHtml': true })
    .select('htmlDocument sheetSource.htmlHash -_id').lean<Pick<OutfitRecord, 'htmlDocument' | 'sheetSource'>>();
  return record ? { html: record.htmlDocument, version: htmlVersionOf(record) } : {};
};

export const getPublishedOutfitBySlug = async (slug: string, env: Env): Promise<PublicOutfitDto | null> => {
  const record = await OutfitModel.findOne({ slug, status: 'published' }).select(PUBLIC_EXCLUDE).lean<OutfitRecord>();
  return record ? publicOutfit(record, createMediaUrlResolver(env)) : null;
};

export const getPublishedOutfitByNumber = async (number: number, env: Env): Promise<PublicOutfitDto | null> => {
  const record = await OutfitModel.findOne({ number, status: 'published' }).select(PUBLIC_EXCLUDE).lean<OutfitRecord>();
  return record ? publicOutfit(record, createMediaUrlResolver(env)) : null;
};

export const getPublishedOutfitById = async (id: string, env: Env): Promise<PublicOutfitDto | null> => {
  if (!isObjectId(id)) return null;
  const record = await OutfitModel.findOne({ _id: id, status: 'published' }).select(PUBLIC_EXCLUDE).lean<OutfitRecord>();
  return record ? publicOutfit(record, createMediaUrlResolver(env)) : null;
};

export const getFeaturedOutfit = async (env: Env): Promise<PublicOutfitDto | null> => {
  const record = await OutfitModel.findOne({ featured: true, status: 'published' })
    .select(PUBLIC_EXCLUDE)
    .sort({ updatedAt: -1 })
    .lean<OutfitRecord>();
  return record ? publicOutfit(record, createMediaUrlResolver(env)) : null;
};

export const OUTFIT_CARD_FIELDS = { slug: 1, title: 1, modelImage: 1, posterImage: 1, updatedAt: 1 } as const;
export type OutfitCardRecord = Pick<OutfitRecord, 'slug' | 'title' | 'modelImage' | 'posterImage' | 'updatedAt'>;

export const toPublicOutfitCard = (record: OutfitCardRecord, resolveUrl: (key: string) => string): PublicOutfitCardDto => ({
  slug: record.slug,
  title: record.title,
  modelImage: {
    key: record.modelImage.key,
    width: record.modelImage.width,
    height: record.modelImage.height,
    url: resolveUrl(record.modelImage.key),
  },
  ...publicPoster(record, resolveUrl),
  updatedAt: record.updatedAt.toISOString(),
});

export const listPublishedSlugs = async (): Promise<OutfitSlugsResponse> => {
  const records = await OutfitModel.find({ status: 'published' })
    .select({ slug: 1, updatedAt: 1 })
    .sort({ updatedAt: -1 })
    .lean<Pick<OutfitRecord, 'slug' | 'updatedAt'>[]>();
  return { items: records.map((record) => ({ slug: record.slug, updatedAt: record.updatedAt.toISOString() })) };
};

export const listPublishedOutfitCards = async (
  query: z.output<typeof publicOutfitCardsQuerySchema>,
  env: Env,
): Promise<PublicOutfitListResponse> => {
  const size = Math.min(query.size ?? (await getListingSettings(env)).looksPageSize, env.PUBLIC_PAGE_SIZE_MAX);
  const filter = { status: 'published' as const, ...searchTextFilter(query.q) };
  const [records, total] = await Promise.all([
    OutfitModel.find(filter)
      .select(OUTFIT_CARD_FIELDS)
      .sort({ updatedAt: -1, _id: -1 })
      .skip((query.page - 1) * size)
      .limit(size)
      .lean<OutfitCardRecord[]>(),
    OutfitModel.countDocuments(filter),
  ]);
  const resolveUrl = createMediaUrlResolver(env);
  const items = records.map((record) => toPublicOutfitCard(record, resolveUrl));
  return { items, total, page: query.page, size };
};
