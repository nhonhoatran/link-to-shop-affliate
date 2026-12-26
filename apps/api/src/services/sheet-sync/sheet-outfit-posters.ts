import type { SyncRunIssueDto } from '@under30ss/shared';
import { OutfitModel, type OutfitRecord } from '../../models/outfit-model';
import { errorTag } from '../automation/automation-lifecycle';
import { RunAbortedError } from '../automation/job-lease-service';
import { storeImage } from '../media-service';
import { fetchRemoteImage } from '../remote-image-fetch-service';
import type { OutfitPathRef } from '../revalidate-web-service';
import { listDriveFolder } from './sheet-drive-folder';
import { outfitKey, rowWarning } from './sheet-outfit-issues';
import { parseOutfitCode } from './sheet-outfit-rows';
import { sheetKeyOf } from './sheet-outfit-write';
import type { SyncStepEnv } from './sheet-sync-steps';

const IMAGE_NAME = /\.(?:png|jpe?g|webp|avif)$/i;

type PosterOutfit = Pick<OutfitRecord, '_id' | 'slug' | 'status' | 'number' | 'posterImage' | 'sheetSource'>;

/**
 * Stores the picture of each outfit's poster folder (`<root>/#18/2.tiktok/*.png`) as its poster image. A poster that
 * cannot be read keeps the stored one and never blocks the outfit itself. Returns how many images were downloaded.
 */
export const syncOutfitPosters = async (
  env: SyncStepEnv,
  numbers: readonly number[],
  maxBytes: number,
  issues: SyncRunIssueDto[],
  refs: OutfitPathRef[],
): Promise<number> => {
  const { ctx, apply, sheet: { posters } } = env;
  if (!apply || !posters || numbers.length === 0) return 0;
  const wantedName = posters.subfolderName.toLowerCase();
  let stored = 0;
  let folders: Map<number | null, string>;
  try {
    folders = new Map((await listDriveFolder(ctx, posters.folderId)).filter(({ folder }) => folder).map(({ id, name }) => [parseOutfitCode(name), id]));
  } catch (error) {
    console.warn(`[sheet-sync] poster folder not readable: ${errorTag(error)}`);
    issues.push(rowWarning('outfit', 0, 'poster-folder', 'Không đọc được thư mục ảnh đại diện trên Drive. Kiểm tra link trong Cài đặt và quyền "Bất kỳ ai có đường liên kết".'));
    return 0;
  }
  for (const number of numbers) {
    const folderId = folders.get(number);
    if (!folderId) continue;
    await env.renew?.();
    try {
      const subfolder = (await listDriveFolder(ctx, folderId)).find(({ folder, name }) => folder && name.toLowerCase().includes(wantedName));
      const image = subfolder && (await listDriveFolder(ctx, subfolder.id)).find(({ folder, name }) => !folder && IMAGE_NAME.test(name));
      if (!image) continue;
      const outfit = await OutfitModel.findOne({ 'sheetSource.key': sheetKeyOf(number) })
        .select({ slug: 1, status: 1, number: 1, posterImage: 1, 'sheetSource.htmlHash': 1 })
        .lean<PosterOutfit>();
      if (!outfit) continue;
      // Replacing a Drive file in place keeps its ID; the HTML it is exported from changes along with it.
      const source = `${image.id}:${outfit.sheetSource?.htmlHash ?? ''}`;
      if (outfit.posterImage?.source === source) continue;
      const bytes = await fetchRemoteImage(`https://drive.google.com/uc?export=download&id=${image.id}`, {
        timeoutMs: ctx.env.REMOTE_IMAGE_FETCH_TIMEOUT_MS, maxBytes, lookup: ctx.io?.lookup, request: ctx.io?.request,
      });
      const posterImage = { ...(await storeImage(ctx, 'model', bytes)), source };
      // `updatedAt` orders the feed, so a new poster must not move the outfit.
      await OutfitModel.updateOne({ _id: outfit._id }, { $set: { posterImage } }, { timestamps: false });
      stored++;
      if (outfit.status === 'published' && !refs.some(({ slug }) => slug === outfit.slug)) refs.push({ slug: outfit.slug, number });
    } catch (error) {
      if (error instanceof RunAbortedError) throw error;
      console.warn(`[sheet-sync] poster ${outfitKey(number)} failed: ${errorTag(error)}`);
      issues.push(rowWarning('outfit', 0, outfitKey(number), 'Không tải được ảnh đại diện trong thư mục Drive, giữ ảnh cũ và sẽ thử lại lượt sau.'));
    }
  }
  return stored;
};
