import { parse, type DefaultTreeAdapterMap } from 'parse5';
import JSON5 from 'json5';
import { z } from 'zod';
import { MAX_ITEMS_PER_OUTFIT, outfitInputSchema, outfitNumberSchema } from '@under30ss/shared';

type Element = DefaultTreeAdapterMap['element'];
type Node = DefaultTreeAdapterMap['node'];

const elements = function* (root: Node): Generator<Element> {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop()!;
    if ('tagName' in node) yield node;
    if ('childNodes' in node) stack.push(...node.childNodes.slice().reverse());
  }
};
const textOf = (node?: Element) => node?.childNodes.map((child) => 'value' in child ? child.value : '').join('').trim() ?? '';
const attr = (node: Element, key: string) => node.attrs.find((a) => a.name === key)?.value;

const itemsSchema = z.array(z.object({
  k: z.string().min(1),
  name: z.string().trim().min(1),
  en: z.string().optional(),
  desc: z.string().optional(),
  img: z.string(),
  url: z.string().trim().min(1),
  side: z.enum(['L', 'R']),
  to: z.tuple([z.number(), z.number()]),
})).min(1).max(MAX_ITEMS_PER_OUTFIT);

const EMBEDDED_IMAGE = /^data:image\/(?:jpeg|jpg|png|webp|avif);base64,([a-z\d+/=\s]+)$/i;

const decodeImage = (src?: string) => {
  const data = EMBEDDED_IMAGE.exec(src ?? '')?.[1];
  if (!data) throw new Error('Thiếu ảnh nhúng');
  return Buffer.from(data, 'base64');
};

const px = (key: string, rules: string) =>
  Number(new RegExp('(?:^|;)\\s*' + key + '\\s*:\\s*(-?[\\d.]+)px', 'i').exec(rules)?.[1]);

// Prefer the fixed .stage size; otherwise the first CSS aspect-ratio (single-poster files).
const aspectRatioOf = (styles: string) => {
  const stage = /\.stage\s*\{([^}]+)\}/i.exec(styles)?.[1] ?? '';
  const css = /aspect-ratio\s*:\s*([\d.]+)\s*\/\s*([\d.]+)/i.exec(styles);
  const ratio = px('width', stage) / px('height', stage) || Number(css?.[1]) / Number(css?.[2]);
  return ratio > 0 && Number.isFinite(ratio) ? ratio : undefined;
};

// Lookbook template (#14): `.photo` frame plus `const items` / `const IM`, giving per-item photos and anchors.
const parseLookbookTemplate = (nodes: Element[], styles: string, script: string, number: number) => {
  const photo = nodes.find((node) => attr(node, 'class')?.split(/\s+/).includes('photo'));
  const img = photo && [...elements(photo)].find((node) => node.tagName === 'img');
  const model = decodeImage(img && attr(img, 'src'));
  const css = /\.photo\s*\{([^}]+)\}/i.exec(styles)?.[1] ?? '';
  const frame = { width: px('width', css), height: px('height', css), left: px('left', css), top: px('top', css) };
  const cover = /\.photo\s+img\s*\{[^}]*object-fit\s*:\s*cover\b/i.test(styles);
  const items = itemsSchema.parse(JSON5.parse(/\bconst\s+items\s*=\s*(\[[\s\S]*?\])\s*;/.exec(script)?.[1] ?? ''));
  const images = z.record(z.string(), z.string()).parse(JSON5.parse(/\bconst\s+IM\s*=\s*(\{[\s\S]*?\})\s*;/.exec(script)?.[1] ?? ''));
  const placeholder = { key: 'pending', width: 1, height: 1 };
  const photos = items.map((item) => decodeImage(images[item.img]));
  const outfit = outfitInputSchema.parse({
    number, slug: 'outfit-' + number, title: 'pending', status: 'published', featured: false, modelImage: placeholder,
    items: items.map((item, order) => ({
      id: item.k, name: item.name, description: item.desc, subtitle: item.en,
      affiliateUrl: item.url, side: item.side === 'L' ? 'left' as const : 'right' as const, order, image: placeholder,
      anchor: { x: (item.to[0] - frame.left) * 100 / frame.width, y: (item.to[1] - frame.top) * 100 / frame.height },
    })),
  });
  return { model, cover, frame, photos, items: outfit.items };
};

const tryLookbookTemplate = (...args: Parameters<typeof parseLookbookTemplate>) => {
  try {
    return parseLookbookTemplate(...args);
  } catch {
    return undefined;
  }
};

// Searches the raw text, not <img> tags: files may keep their pictures in CSS or in script data.
const largestEmbeddedImage = (html: string): Buffer | undefined => {
  let largest = '';
  for (const [, data] of html.matchAll(/data:image\/(?:jpeg|jpg|png|webp|avif);base64,([a-z\d+/=]+)/gi)) {
    if (data!.length > largest.length) largest = data!;
  }
  return largest ? Buffer.from(largest, 'base64') : undefined;
};

const OUTFIT_NUMBER_IN_TITLE = /Outfit\s*#\s*(\d+)/i;

// "Under30ss – Outfit #16 – Dark Korean Streetwear – 974.740đ" → "Dark Korean Streetwear".
const nameAfterNumber = (text: string) => {
  const match = OUTFIT_NUMBER_IN_TITLE.exec(text);
  if (!match) return '';
  return text.slice(match.index + match[0].length).split(/\s+[-–—|•·]\s+/).map((part) => part.replace(/^[\s\-–—•·:|]+/, '').trim()).find(Boolean) ?? '';
};

/**
 * The page is shown exactly as it is, so its structure is never a reason to reject it: whatever cannot be read is
 * left undefined for the caller to fill from the Sheet. Literal data only; the script is never evaluated.
 */
export const readOutfitHtml = (html: string, sheetNumber: number | undefined) => {
  const nodes = [...elements(parse(html))];
  const tag = (name: string) => nodes.find((node) => node.tagName === name);
  const content = (name: string) => nodes.filter((node) => node.tagName === name).map(textOf).join('\n');
  const pageTitle = textOf(tag('title'));
  const number = sheetNumber ?? outfitNumberSchema.safeParse(Number(OUTFIT_NUMBER_IN_TITLE.exec(pageTitle)?.[1])).data;
  const styles = content('style');
  const template = number === undefined ? undefined : tryLookbookTemplate(nodes, styles, content('script'), number);
  return {
    number,
    title: textOf(tag('h1')) || nameAfterNumber(pageTitle),
    coverImage: template?.model ?? largestEmbeddedImage(html),
    aspectRatio: aspectRatioOf(styles),
    template,
  };
};
