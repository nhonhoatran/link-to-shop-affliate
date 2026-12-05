import { AI_LINK_TOKEN, type AiContentOutput } from '@under30ss/shared';
import { notFound } from '../../lib/app-error';
import { isObjectId } from '../../lib/object-id';
import { OutfitModel, type OutfitItemDoc, type OutfitOpsDoc } from '../../models/outfit-model';
import type { AiFeatureHandler } from './ai-feature-registry';

export const AI_STRAY_LINK_WARNING = 'Đã bỏ đường dẫn lạ do AI tự viết';

interface ContentSource {
  title: string;
  number?: number;
  items: OutfitItemDoc[];
  ops?: Pick<OutfitOpsDoc, 'content'>;
}

// TLDs match lowercase only and skip short Vietnamese words ("co", "ly"); a domain never starts mid-word ("học.me").
const STRAY_LINK_TLDS = ['com', 'vn', 'net', 'org', 'shop', 'store', 'io', 'me', 'info', 'link', 'ee', 'xyz'];
// The real link only ever comes from the {{link}} token, which the admin page swaps for SITE_URL/<number>.
const STRAY_LINK = new RegExp(
  `(?:[Hh][Tt][Tt][Pp][Ss]?:\\/\\/|[Ww][Ww][Ww]\\.)\\S*|#?(?<![\\p{L}\\p{M}\\p{N}])\\b[a-zA-Z0-9][a-zA-Z0-9-]*(?:\\.[a-zA-Z0-9-]+)*\\.(?:${STRAY_LINK_TLDS.join('|')})\\b(?:\\/\\S*)?`,
  'gu',
);

const hasStrayLink = (text: string): boolean =>
  text.split(AI_LINK_TOKEN).some((part, index) => (index > 0 && part.startsWith('/')) || part.match(STRAY_LINK) !== null);

// Strips around the token, never through it: "https://site.vn/{{link}}" keeps "{{link}}".
const stripLinks = (text: string): string =>
  hasStrayLink(text)
    ? text
        .split(AI_LINK_TOKEN)
        // A path glued after the token ("{{link}}/x") would break the real link once it is swapped in.
        .map((part, index) => (index > 0 ? part.replace(/^\/\S*/, '') : part).replace(STRAY_LINK, '').replace(/[ \t]{2,}/g, ' '))
        .join(AI_LINK_TOKEN)
        .split('\n')
        .map((line) => line.trimEnd())
        .join('\n')
        .trim()
    : text;

const pickSavedContent = (ops: ContentSource['ops']) => {
  const { caption, hashtags, pinnedComment } = ops?.content ?? {};
  const saved = Object.fromEntries(Object.entries({ caption, hashtags, pinnedComment }).filter(([, value]) => value?.trim()));
  return Object.keys(saved).length > 0 ? saved : undefined;
};

export const contentHandler: AiFeatureHandler = {
  // Everything comes from the database by id: the browser never supplies text that ends up in the prompt.
  buildInput: async (request) => {
    const outfit = isObjectId(request.outfitId)
      ? await OutfitModel.findById(request.outfitId).select({ title: 1, number: 1, items: 1, 'ops.content': 1 }).lean<ContentSource>()
      : null;
    if (!outfit) throw notFound('Không tìm thấy outfit');
    return {
      title: outfit.title,
      ...(outfit.number !== undefined ? { number: outfit.number } : {}),
      items: outfit.items
        .filter((item) => !item.hidden)
        .map(({ name, variant, productCode, description, price, isFlashSale }) => ({ name, variant, productCode, description, price, isFlashSale })),
      savedContent: pickSavedContent(outfit.ops),
    };
  },
  postProcess: async (output) => {
    const draft = output as AiContentOutput;
    const found = [draft.caption, draft.hashtags, draft.pinnedComment].some(hasStrayLink);
    const result: AiContentOutput = {
      caption: stripLinks(draft.caption),
      hashtags: stripLinks(draft.hashtags),
      pinnedComment: stripLinks(draft.pinnedComment),
      reviewReasons: draft.reviewReasons,
    };
    return { result, warnings: found ? [AI_STRAY_LINK_WARNING] : [] };
  },
};
