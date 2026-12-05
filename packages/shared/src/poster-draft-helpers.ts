import { approvedDesktopDraftSchema, desktopDraftSchema, type DesktopDraft, type DesktopDraftItem } from './desktop-session-schema';
import { DESKTOP_IMPORT_VERSION, importCommitContentSchema, type ImportCommitContent } from './desktop-import-contract';
import { percentRectSchema, sourcePointToModel, type PercentRect, type PosterAnalysis } from './poster-analysis-schema';
import { slugifyVietnamese } from './slugify-vietnamese';

const fileStem = (filename: string): string => {
  const name = filename.slice(Math.max(filename.lastIndexOf('/'), filename.lastIndexOf('\\')) + 1);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
};

export const draftFromAnalysis = (analysis: PosterAnalysis, filename: string): DesktopDraft => {
  const title = (analysis.title || fileStem(filename)).slice(0, 120);
  let slug = slugifyVietnamese(title).slice(0, 65).replace(/-+$/, '') || 'look';
  if (['featured', 'slugs', 'feed'].includes(slug)) slug = `look-${slug}`;
  return desktopDraftSchema.parse({ title, slug, seoDescription: analysis.description || '',
    collection: { name: title.slice(0, 80), slug, description: analysis.description || '' },
    modelCrop: analysis.modelCrop, reviewReasons: analysis.reviewReasons,
    items: analysis.items.map((item) => ({ ...item, name: item.name || '', subtitle: item.subtitle || '',
      description: item.description || '', affiliateUrl: '' })),
  });
};

export const newDraftItem = (items: DesktopDraftItem[]): DesktopDraftItem => ({
  id: globalThis.crypto.randomUUID(), name: '', subtitle: '', description: '', affiliateUrl: '', side: 'left',
  order: items.filter((item) => item.side === 'left').length, crop: null, sourceAnchor: null, reviewReasons: [],
});

export const normalizeOrders = (items: DesktopDraftItem[]): DesktopDraftItem[] => {
  const orderById = new Map<string, number>();
  for (const side of ['left', 'right'] as const) items.filter((item) => item.side === side).sort((a, b) => a.order - b.order)
    .forEach((item, index) => orderById.set(item.id, index));
  return items.map((item) => ({ ...item, order: orderById.get(item.id) ?? item.order }));
};

export const patchDraftItem = (items: DesktopDraftItem[], id: string, patch: Partial<DesktopDraftItem>): DesktopDraftItem[] => {
  const source = items.find((item) => item.id === id);
  if (!source) return items;
  const changed = { ...source, ...patch };
  if (patch.order === undefined && patch.side === undefined) return items.map((item) => item.id === id ? changed : item);
  const target = items.filter((item) => item.id !== id && item.side === changed.side).sort((a, b) => a.order - b.order);
  target.splice(Math.max(0, Math.min(changed.order, target.length)), 0, changed);
  const targetIds = new Set(target.map((item) => item.id));
  return normalizeOrders([...items.filter((item) => !targetIds.has(item.id)), ...target.map((item, order) => ({ ...item, order }))]);
};

export const draftIssueLabel = (path: PropertyKey[], message: string): string => {
  const labels: Record<string, string> = { title: 'Tiêu đề outfit', slug: 'Slug', seoDescription: 'Mô tả SEO', collection: 'Bộ sưu tập',
    name: 'Tên', description: 'Mô tả', items: 'Món', modelCrop: 'Vùng người mẫu', crop: 'Vùng ảnh', sourceAnchor: 'Điểm nối',
    affiliateUrl: 'Link mua hàng', width: 'Chiều rộng', height: 'Chiều cao', x: 'Tọa độ X', y: 'Tọa độ Y', order: 'Thứ tự', side: 'Cột' };
  return `${path.map((part) => typeof part === 'number' ? part + 1 : labels[String(part)] ?? String(part)).join(' → ')}: ${message}`;
};

export const pixelCrop = (rect: PercentRect, width: number, height: number) => {
  percentRectSchema.parse(rect);
  const left = Math.min(width - 1, Math.floor((rect.x / 100) * width));
  const top = Math.min(height - 1, Math.floor((rect.y / 100) * height));
  const right = Math.max(left + 1, Math.min(width, Math.ceil(((rect.x + rect.width) / 100) * width)));
  const bottom = Math.max(top + 1, Math.min(height, Math.ceil(((rect.y + rect.height) / 100) * height)));
  return { left, top, width: right - left, height: bottom - top };
};

export interface ImportCommitContentSource {
  draft: unknown;
  modelMediaId: string | null;
  itemMediaIds: Record<string, string>;
}

/** The payload hash stays with the caller because it needs a SHA-256 implementation (node:crypto or Web Crypto). */
export const buildImportCommitContent = (source: ImportCommitContentSource): ImportCommitContent => {
  const draft = approvedDesktopDraftSchema.parse(source.draft);
  if (!source.modelMediaId) throw new Error('Thiếu ảnh người mẫu');
  return importCommitContentSchema.parse({ contractVersion: DESKTOP_IMPORT_VERSION,
    collection: { ...draft.collection, coverMediaId: source.modelMediaId },
    outfit: { title: draft.title, slug: draft.slug, seoDescription: draft.seoDescription,
      modelMediaId: source.modelMediaId, items: draft.items.map((item) => {
        const mediaId = source.itemMediaIds[item.id];
        if (!mediaId) throw new Error('Thiếu ảnh món đã crop');
        const anchor = item.sourceAnchor ? sourcePointToModel(item.sourceAnchor, draft.modelCrop!) : null;
        return { id: item.id, name: item.name, subtitle: item.subtitle, description: item.description,
          side: item.side, order: item.order, affiliateUrl: item.affiliateUrl, mediaId, ...(anchor ? { anchor } : {}) };
      }) },
  });
};
