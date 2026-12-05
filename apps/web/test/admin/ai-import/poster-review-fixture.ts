import type { DesktopDraft, PosterImportDetailDto, PosterReviewDto } from '@under30ss/shared';
import { makeJob } from '../ai/ai-job-fixture';

export const JOB_ID = '64b7f0c2a1b2c3d4e5f60301';
export const OUTFIT_ID = '64b7f0c2a1b2c3d4e5f60401';
export const COLLECTION_ID = '64b7f0c2a1b2c3d4e5f60402';

export const makeDraft = (): DesktopDraft => ({
  title: 'Street look',
  slug: 'street-look',
  seoDescription: 'Mô tả ngắn',
  collection: { name: 'Street look', slug: 'street-look', description: '' },
  modelCrop: { x: 5, y: 5, width: 90, height: 90 },
  reviewReasons: ['Kiểm tra màu giày'],
  items: [
    {
      id: 'item-a', name: 'Áo blazer', subtitle: '', description: '', side: 'left', order: 0,
      crop: { x: 10, y: 10, width: 30, height: 30 }, sourceAnchor: { x: 30, y: 30 }, affiliateUrl: '', reviewReasons: [],
    },
    {
      id: 'item-b', name: 'Giày sneaker', subtitle: '', description: '', side: 'right', order: 0,
      crop: { x: 50, y: 60, width: 30, height: 30 }, sourceAnchor: null, affiliateUrl: '', reviewReasons: ['Màu có thể lệch'],
    },
  ],
});

export const makeReview = (patch: Partial<PosterReviewDto> = {}): PosterReviewDto => ({
  jobId: JOB_ID,
  attachmentId: '64b7f0c2a1b2c3d4e5f60302',
  filename: 'poster-1.png',
  draft: makeDraft(),
  revision: 1,
  locked: false,
  receipt: null,
  updatedAt: '2026-12-05T03:00:00.000Z',
  ...patch,
});

export const makeDetail = (patch: Partial<PosterImportDetailDto> = {}): PosterImportDetailDto => ({
  job: makeJob({ id: JOB_ID, feature: 'posterImport', status: 'done', outfitId: null, outfitTitle: null, queuePosition: null }),
  status: 'review',
  review: makeReview(),
  source: {
    attachmentId: '64b7f0c2a1b2c3d4e5f60302',
    width: 1000,
    height: 2000,
    contentPath: '/api/admin/ai/attachments/64b7f0c2a1b2c3d4e5f60302/content',
  },
  ...patch,
});

export const DONE_RECEIPT = {
  status: 'complete' as const,
  retryOnly: false,
  error: null,
  outfitId: OUTFIT_ID,
  collectionId: COLLECTION_ID,
  adminOutfitPath: `/admin/outfits/${OUTFIT_ID}`,
  adminCollectionPath: `/admin/collections/${COLLECTION_ID}`,
};
