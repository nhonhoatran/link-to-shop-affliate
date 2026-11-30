import type { Anchor, ImageWithUrl, OutfitItem } from '@under30ss/shared';
import { parseWholeVndText } from '@/lib/parse-whole-vnd-text';

export type Side = OutfitItem['side'];

export interface EditorItem {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  image: ImageWithUrl;
  side: Side;
  order: number;
  anchor: Anchor | undefined;
  affiliateUrl: string;
  /** Upper-case catalogue code ("P23"); empty when the item is not tied to a product. */
  productCode: string;
  variant: string;
  /** Whole VND as typed; empty = no price. Parsed only when the input is built. */
  price: string;
  isFlashSale: boolean;
  hidden: boolean;
  promptHint: string;
}

export type ItemPatch = Partial<Omit<EditorItem, 'id' | 'side' | 'order' | 'anchor'>>;

/** Item as stored (admin API); optional operations fields become empty editor values. */
export type StoredItem = Omit<OutfitItem, 'image'> & { image: ImageWithUrl };

const imageRef = ({ key, width, height }: ImageWithUrl) => ({ key, width, height });

export const emptyItemFields = {
  productCode: '',
  variant: '',
  price: '',
  isFlashSale: false,
  hidden: false,
  promptHint: '',
} as const;

export const itemFromStored = (item: StoredItem): EditorItem => ({
  id: item.id,
  name: item.name,
  subtitle: item.subtitle ?? '',
  description: item.description ?? '',
  image: item.image,
  side: item.side,
  order: item.order,
  anchor: item.anchor,
  affiliateUrl: item.affiliateUrl,
  productCode: item.productCode ?? '',
  variant: item.variant ?? '',
  price: item.price === undefined ? '' : String(item.price),
  isFlashSale: item.isFlashSale ?? false,
  hidden: item.hidden ?? false,
  promptHint: item.promptHint ?? '',
});

/** Typed price to a number; text that is not a whole number maps to -1 so the shared schema reports it. */
export const parsePriceText = (text: string): number => parseWholeVndText(text) ?? -1;

/** Empty optional fields are left out of the request body. */
export const itemToInput = (item: EditorItem) => ({
  id: item.id,
  name: item.name,
  ...(item.subtitle ? { subtitle: item.subtitle } : {}),
  ...(item.description ? { description: item.description } : {}),
  image: imageRef(item.image),
  side: item.side,
  order: item.order,
  ...(item.anchor ? { anchor: item.anchor } : {}),
  affiliateUrl: item.affiliateUrl,
  ...(item.productCode ? { productCode: item.productCode } : {}),
  ...(item.variant ? { variant: item.variant } : {}),
  ...(item.price.trim() ? { price: parsePriceText(item.price) } : {}),
  ...(item.isFlashSale ? { isFlashSale: true } : {}),
  ...(item.hidden ? { hidden: true } : {}),
  ...(item.promptHint ? { promptHint: item.promptHint } : {}),
});
