import { createHash } from 'node:crypto';
import { OUTFIT_TITLE_MAX, type ImageRef, type SyncRunIssueDto } from '@under30ss/shared';
import { AppError } from '../../lib/app-error';
import { RunAbortedError } from '../automation/job-lease-service';
import { guardedGet, readBodyCapped } from '../guarded-https';
import { storeImage } from '../media-service';
import { processImage } from '../image-processing-service';
import type { OutfitPathRef } from '../revalidate-web-service';
import { fetchRemoteImage } from '../remote-image-fetch-service';
import { getUploadMaxMb } from '../settings-service';
import { extractLinkUrl, plainTextCell } from '../sheet-import/sheet-cell-parsers';
import { OutfitModel, type OutfitRecord } from '../../models/outfit-model';
import { OUTFIT_ALIASES } from '../sheet-import/sheet-aliases';
import { readSheetTable } from '../sheet-import/sheet-table';
import { parseImageSource, type ImageSource } from './sheet-drive-link';
import { readOutfitHtml } from './sheet-html-parser';
import { rowError, outfitKey } from './sheet-outfit-issues';
import { assertReadable } from './sheet-outfit-load';
import { parseOutfitCode } from './sheet-outfit-rows';
import { revalidateOutfits } from './sheet-outfit-missing';
import { syncOutfitPosters } from './sheet-outfit-posters';
import { createOutfitFromPlan, sheetKeyOf, touchSeen, updateOutfitFromPlan } from './sheet-outfit-write';
import type { SyncStep, SyncStepEnv } from './sheet-sync-steps';

const COLUMNS = {
  htmlVersion: OUTFIT_ALIASES.htmlVersion!, outfitNumber: OUTFIT_ALIASES.outfitNumber!,
  title: OUTFIT_ALIASES.title!, modelImage: OUTFIT_ALIASES.modelImage!,
};

const looksLikeHtml = (text: string): boolean => /<[a-z!]/i.test(text) && !text.includes('\0');

const downloadHtml = async ({ ctx }: SyncStepEnv, source: ImageSource, maxBytes: number) =>
  guardedGet(source.fetchUrl, {
    timeoutMs: ctx.env.REMOTE_IMAGE_FETCH_TIMEOUT_MS,
    maxRedirects: 3,
    headers: { Accept: 'text/html, application/octet-stream' },
    lookup: ctx.io?.lookup,
    request: ctx.io?.request,
  }, async (response) => {
    // Drive answers 200 with its own sign-in or warning page when it does not hand over the file; only real files are attachments.
    const isDrivePage = source.driveId && !response.headers['content-disposition'];
    if (response.statusCode !== 200 || isDrivePage) {
      response.destroy();
      throw new Error('Không tải được HTML');
    }
    return (await readBodyCapped(response, maxBytes)).toString('utf8');
  });

/** An unusable image (AppError) falls through to the next source; storage failures still stop the row so it is retried. */
const orUndefined = async <T>(attempt: () => Promise<T>): Promise<T | undefined> => {
  try {
    return await attempt();
  } catch (error) {
    if (error instanceof AppError) return undefined;
    throw error;
  }
};

type LookbookTemplate = NonNullable<ReturnType<typeof readOutfitHtml>['template']>;

const storeTemplateItems = async ({ items, photos, cover, frame }: LookbookTemplate, { width, height }: ImageRef, save: (kind: 'item', bytes: Buffer) => Promise<ImageRef>) => {
  // Undo the template's centered object-fit crop: native anchors refer to the full photo.
  const scale = Math.max(frame.width / width, frame.height / height);
  const stored: LookbookTemplate['items'] = [];
  for (const [i, item] of items.entries()) {
    const anchor = cover && item.anchor ? {
      x: 50 + (item.anchor.x - 50) * frame.width / (width * scale),
      y: 50 + (item.anchor.y - 50) * frame.height / (height * scale),
    } : item.anchor;
    stored.push({ ...item, anchor, image: await save('item', photos[i]!) });
  }
  return stored;
};

export const outfitSyncStep: SyncStep = {
  tab: 'outfit',
  async run(env) {
    const { sheet, client, apply, ctx } = env;
    const table = readSheetTable(await client.readRange(sheet.outfitRange), COLUMNS, ['htmlVersion']);
    assertReadable(table, sheet.outfitRange);
    const counts = { read: table.rows.length, create: 0, update: 0, unchanged: 0, skip: 0, error: 0 };
    const issues: SyncRunIssueDto[] = [];
    const refs: OutfitPathRef[] = [];
    const sources = new Set<string>();
    const seen = new Set<number>();
    const maxBytes = (await getUploadMaxMb(ctx.env)) * 1024 * 1024;
    const now = new Date();
    let fetched = 0;
    try {
      for (const row of table.rows) {
        const cell = table.cell(row, 'htmlVersion');
        if (!cell) {
          counts.skip++;
          continue;
        }
        await env.renew?.();
        const sheetNumber = parseOutfitCode(plainTextCell(table.cell(row, 'outfitNumber') ?? '')) ?? undefined;
        let key = sheetNumber === undefined ? 'HTML-' + row.row : outfitKey(sheetNumber);
        let problem = 'Không tải được Bản HTML. Kiểm tra link HTTPS và quyền xem file.';
        try {
          const source = parseImageSource(extractLinkUrl(cell));
          if (!source) throw new Error(problem);
          if (sources.has(source.url)) {
            counts.skip++;
            continue;
          }
          sources.add(source.url);
          const html = await downloadHtml(env, source, maxBytes);
          problem = 'Link Bản HTML không trỏ tới file HTML.';
          if (!looksLikeHtml(html)) throw new Error(problem);
          const page = readOutfitHtml(html, sheetNumber);
          const { number, template } = page;
          problem = 'Thiếu mã outfit. Điền cột "Mã outfit" trong Sheet (ví dụ #15).';
          if (number === undefined) throw new Error(problem);
          key = outfitKey(number);
          problem = 'Trùng mã outfit trong các file HTML.';
          if (seen.has(number)) throw new Error(problem);
          seen.add(number);
          const htmlHash = createHash('sha256').update(html).digest('hex');
          problem = 'Không đọc được outfit hiện có.';
          const existing = await OutfitModel.findOne({ 'sheetSource.key': sheetKeyOf(number) }).lean<OutfitRecord>()
            ?? await OutfitModel.findOne({ number, 'sheetSource.key': { $exists: false } }).lean<OutfitRecord>()
            ?? undefined;
          if (existing?.sheetSource?.hasHtml && existing.sheetSource.htmlHash === htmlHash) {
            if (apply) await touchSeen([existing._id], now);
            counts.unchanged++;
            continue;
          }
          problem = 'Không lưu được ảnh của outfit, sẽ thử lại lượt sau.';
          const save = async (kind: 'model' | 'item', bytes: Buffer): Promise<ImageRef> => {
            await env.renew?.();
            fetched++;
            if (apply) return storeImage(ctx, kind, bytes);
            const { width, height } = await processImage(bytes, kind, ctx.env);
            return { key: 'preview', width, height };
          };
          const imageCell = parseImageSource(table.cell(row, 'modelImage') ?? '');
          const cover = await orUndefined(async () => page.coverImage && save('model', page.coverImage))
            ?? await orUndefined(async () => imageCell && save('model', await fetchRemoteImage(imageCell.fetchUrl, {
              timeoutMs: ctx.env.REMOTE_IMAGE_FETCH_TIMEOUT_MS, maxBytes, lookup: ctx.io?.lookup, request: ctx.io?.request,
            })))
            ?? existing?.modelImage;
          if (!cover) {
            problem = 'Chưa có ảnh đại diện: Bản HTML không có ảnh nhúng và cột "Ảnh mẫu" trống hoặc không tải được.';
            throw new Error(problem);
          }
          const items = template ? await orUndefined(() => storeTemplateItems(template, cover, save)) ?? [] : [];
          const outfit = {
            title: (page.title || plainTextCell(table.cell(row, 'title') ?? '') || existing?.title || `Outfit ${key}`).slice(0, OUTFIT_TITLE_MAX),
            status: existing?.status ?? ctx.env.SHEET_NEW_OUTFIT_STATUS, modelImage: cover, items, tracked: [],
          };
          if (apply) {
            await env.renew?.();
            problem = 'Không lưu được outfit. Kiểm tra mã trùng hoặc thay đổi đồng thời.';
            const plan = {
              row: { number }, existing, html: { hash: htmlHash, document: html, aspectRatio: page.aspectRatio ?? cover.width / cover.height, scrolls: !page.aspectRatio },
              next: outfit,
            };
            const result = existing
              ? { status: await updateOutfitFromPlan(plan, now), slug: existing.slug }
              : await createOutfitFromPlan(plan, now);
            if (result.status === 'conflict') throw new Error(problem);
            if (plan.next.status === 'published') refs.push({ slug: result.slug, number });
          }
          counts[existing ? 'update' : 'create']++;
        } catch (error) {
          if (error instanceof RunAbortedError) throw error;
          counts.error++;
          issues.push(rowError('outfit', row.row, key, problem));
        }
      }
      fetched += await syncOutfitPosters(env, [...seen], maxBytes, issues, refs);
    } finally {
      if (refs.length) await revalidateOutfits(env, refs);
    }
    return { counts, issues, images: { fetched, pending: 0 } };
  },
};
