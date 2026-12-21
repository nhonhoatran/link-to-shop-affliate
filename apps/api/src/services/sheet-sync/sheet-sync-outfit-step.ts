import { createHash } from 'node:crypto';
import type { SyncRunIssueDto } from '@under30ss/shared';
import { RunAbortedError } from '../automation/job-lease-service';
import { guardedGet, readBodyCapped } from '../guarded-https';
import { storeImage } from '../media-service';
import { processImage } from '../image-processing-service';
import type { OutfitPathRef } from '../revalidate-web-service';
import { getUploadMaxMb } from '../settings-service';
import { extractLinkUrl } from '../sheet-import/sheet-cell-parsers';
import { OutfitModel, type OutfitRecord } from '../../models/outfit-model';
import { OUTFIT_ALIASES } from '../sheet-import/sheet-aliases';
import { readSheetTable } from '../sheet-import/sheet-table';
import { parseImageSource } from './sheet-drive-link';
import { parseOutfitHtml } from './sheet-html-parser';
import { rowError, outfitKey } from './sheet-outfit-issues';
import { assertReadable } from './sheet-outfit-load';
import { revalidateOutfits } from './sheet-outfit-missing';
import { createOutfitFromPlan, sheetKeyOf, touchSeen, updateOutfitFromPlan } from './sheet-outfit-write';
import type { SyncStep, SyncStepEnv } from './sheet-sync-steps';

const downloadHtml = async ({ ctx }: SyncStepEnv, url: string, maxBytes: number) =>
  guardedGet(url, {
    timeoutMs: ctx.env.REMOTE_IMAGE_FETCH_TIMEOUT_MS,
    maxRedirects: 3,
    headers: { Accept: 'text/html, application/octet-stream' },
    lookup: ctx.io?.lookup,
    request: ctx.io?.request,
  }, async (response) => {
    if (response.statusCode !== 200) {
      response.destroy();
      throw new Error('Không tải được HTML');
    }
    return (await readBodyCapped(response, maxBytes)).toString('utf8');
  });

export const outfitSyncStep: SyncStep = {
  tab: 'outfit',
  async run(env) {
    const { sheet, client, apply, ctx } = env;
    const table = readSheetTable(await client.readRange(sheet.outfitRange), { htmlVersion: OUTFIT_ALIASES.htmlVersion! }, ['htmlVersion']);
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
        let key = 'HTML-' + row.row;
        let problem = 'Không tải được Bản HTML. Kiểm tra link HTTPS và quyền xem file.';
        try {
          const source = parseImageSource(extractLinkUrl(cell));
          if (!source) throw new Error(problem);
          if (sources.has(source.url)) {
            counts.skip++;
            continue;
          }
          sources.add(source.url);
          const html = await downloadHtml(env, source.fetchUrl, maxBytes);
          problem = 'Bản HTML không đọc được. Cần tiêu đề có "Outfit #số" và ít nhất một ảnh nhúng; nếu file có danh sách món (const items) thì danh sách phải đúng mẫu.';
          const { number, outfit, model, photos, cover, frame, aspectRatio, poster } = parseOutfitHtml(html, ctx.env.SHEET_NEW_OUTFIT_STATUS);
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
          problem = 'Không xử lý được ảnh trong Bản HTML.';
          const save = async (kind: 'model' | 'item', bytes: Buffer) => {
            await env.renew?.();
            if (apply) return storeImage(ctx, kind, bytes);
            const { width, height } = await processImage(bytes, kind, ctx.env);
            return { key: 'preview', width, height };
          };
          outfit.modelImage = await save('model', model);
          // Undo the template's centered object-fit crop: native anchors refer to the full photo.
          if (cover) {
            const { width, height } = outfit.modelImage;
            const scale = Math.max(frame.width / width, frame.height / height);
            for (const { anchor } of outfit.items) {
              if (!anchor) continue;
              anchor.x = 50 + (anchor.x - 50) * frame.width / (width * scale);
              anchor.y = 50 + (anchor.y - 50) * frame.height / (height * scale);
            }
          }
          for (const [i, item] of outfit.items.entries()) item.image = await save('item', photos[i]!);
          fetched += photos.length + 1;
          if (apply) {
            await env.renew?.();
            problem = 'Không lưu được outfit. Kiểm tra mã trùng hoặc thay đổi đồng thời.';
            const plan = {
              row: { number }, existing, html: { hash: htmlHash, document: html, aspectRatio: aspectRatio ?? (poster ? outfit.modelImage.width / outfit.modelImage.height : undefined) },
              next: { ...outfit, status: existing?.status ?? outfit.status, tracked: [] },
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
    } finally {
      if (refs.length) await revalidateOutfits(env, refs);
    }
    return { counts, issues, images: { fetched, pending: 0 } };
  },
};
