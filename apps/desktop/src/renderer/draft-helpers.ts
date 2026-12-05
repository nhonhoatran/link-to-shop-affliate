import { slugifyVietnamese, type DesktopDraft, type DesktopFile } from '@under30ss/shared';

export { draftIssueLabel, newDraftItem, normalizeOrders, patchDraftItem } from '@under30ss/shared';

export const manualDraft = (file: DesktopFile): DesktopDraft => {
  const title = file.name.replace(/\.[^.]+$/, '').slice(0, 120);
  return { title, slug: slugifyVietnamese(title), seoDescription: '', modelCrop: null,
    collection: { name: title.slice(0, 80), slug: slugifyVietnamese(title), description: '' }, items: [], reviewReasons: [] };
};
