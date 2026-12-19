import { parse, type DefaultTreeAdapterMap } from 'parse5';
import JSON5 from 'json5';
import { z } from 'zod';
import { MAX_ITEMS_PER_OUTFIT, type OutfitStatus, outfitInputSchema, outfitNumberSchema } from '@under30ss/shared';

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

const decodeImage = (src?: string) => {
  const data = /^data:image\/(?:jpeg|jpg|png|webp|avif);base64,([a-z\d+/=\s]+)$/i.exec(src ?? '')?.[1];
  if (!data) throw new Error('Thiếu ảnh nhúng');
  return Buffer.from(data, 'base64');
};

// Read literal data only. Never evaluate the script or render the remote document.
export const parseOutfitHtml = (html: string, status: OutfitStatus) => {
  const nodes = [...elements(parse(html))];
  const tag = (name: string) => nodes.find((node) => node.tagName === name);
  const content = (name: string) => nodes.filter((node) => node.tagName === name).map(textOf).join('\n');
  const title = /^Outfit\s*#(\d+)\s*(.*)$/i.exec(textOf(tag('title')));
  const number = outfitNumberSchema.parse(Number(title?.[1]));
  const photo = nodes.find((node) => attr(node, 'class')?.split(/\s+/).includes('photo'));
  const img = photo && [...elements(photo)].find((node) => node.tagName === 'img');
  const model = decodeImage(img && attr(img, 'src'));
  const styles = content('style');
  const css = /\.photo\s*\{([^}]+)\}/i.exec(styles)?.[1] ?? '';
  const px = (key: string, rules = css) => Number(new RegExp('(?:^|;)\\s*' + key + '\\s*:\\s*(-?[\\d.]+)px', 'i').exec(rules)?.[1]);
  const stage = /\.stage\s*\{([^}]+)\}/i.exec(styles)?.[1] ?? '';
  const ratio = px('width', stage) / px('height', stage);
  const aspectRatio = ratio > 0 && Number.isFinite(ratio) ? ratio : undefined;
  const frame = { width: px('width'), height: px('height'), left: px('left'), top: px('top') };
  const cover = /\.photo\s+img\s*\{[^}]*object-fit\s*:\s*cover\b/i.test(styles);
  const script = content('script');
  const items = itemsSchema.parse(JSON5.parse(/\bconst\s+items\s*=\s*(\[[\s\S]*?\])\s*;/.exec(script)?.[1] ?? ''));
  const images = z.record(z.string(), z.string()).parse(JSON5.parse(/\bconst\s+IM\s*=\s*(\{[\s\S]*?\})\s*;/.exec(script)?.[1] ?? ''));
  const placeholder = { key: 'pending', width: 1, height: 1 };
  const outfit = outfitInputSchema.parse({
    number, title: textOf(tag('h1')) || title?.[2], slug: 'outfit-' + number,
    status, featured: false, showArrows: true, modelImage: placeholder,
    items: items.map((item, order) => ({
      id: item.k, name: item.name, description: item.desc, subtitle: item.en,
      affiliateUrl: item.url, side: item.side === 'L' ? 'left' : 'right', order, image: placeholder,
      anchor: { x: (item.to[0] - frame.left) * 100 / frame.width, y: (item.to[1] - frame.top) * 100 / frame.height },
    })),
  });
  return { number, outfit, model, cover, frame, aspectRatio, photos: items.map((item) => decodeImage(images[item.img])) };
};
