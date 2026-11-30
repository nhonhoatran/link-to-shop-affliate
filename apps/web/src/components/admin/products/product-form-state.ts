import { normalizeProductCode, type CommissionUnit, type ProductDto } from '@under30ss/shared';
import { parseWholeVndText } from '@/lib/parse-whole-vnd-text';

/** Every field is text in the form; numbers are parsed when the form is submitted. */
export interface ProductFormValues {
  code: string;
  name: string;
  affiliateUrl: string;
  imageUrl: string;
  price: string;
  isFlashSale: boolean;
  soldCount: string;
  stock: string;
  variants: string;
  commissionValue: string;
  commissionUnit: '' | CommissionUnit;
  note: string;
}

export const emptyProductValues: ProductFormValues = {
  code: '',
  name: '',
  affiliateUrl: '',
  imageUrl: '',
  price: '',
  isFlashSale: false,
  soldCount: '',
  stock: '',
  variants: '',
  commissionValue: '',
  commissionUnit: '',
  note: '',
};

const text = (value: number | undefined): string => (value === undefined ? '' : String(value));

export const fromProduct = (dto: ProductDto): ProductFormValues => ({
  code: dto.code,
  name: dto.name,
  affiliateUrl: dto.affiliateUrl,
  imageUrl: dto.imageUrl ?? '',
  price: text(dto.price),
  isFlashSale: dto.isFlashSale ?? false,
  soldCount: text(dto.soldCount),
  stock: text(dto.stock),
  variants: dto.variants ?? '',
  commissionValue: text(dto.commissionValue),
  commissionUnit: dto.commissionUnit ?? '',
  note: dto.note ?? '',
});

/** Empty -> left out; a number -> number; anything else is passed on so the schema reports it on the field. */
const toDecimal = (raw: string): number | string | undefined => {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed === '') return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : raw.trim();
};

/** Whole dong (price, sold, stock): "289.000" is 289000, never 289. */
const toWholeNumber = (raw: string): number | string | undefined => {
  const trimmed = raw.trim();
  if (trimmed === '') return undefined;
  return parseWholeVndText(trimmed) ?? trimmed;
};

const optionalText = (raw: string): string | undefined => (raw.trim() === '' ? undefined : raw);

/** Shape sent to the API; empty optional fields are left out so the server clears them (PUT replaces the product). */
export const toProductInput = (values: ProductFormValues): Record<string, unknown> => {
  const entries: Array<[string, unknown]> = [
    ['code', normalizeProductCode(values.code)],
    ['name', values.name],
    ['affiliateUrl', values.affiliateUrl.trim()],
    ['imageUrl', optionalText(values.imageUrl.trim())],
    ['price', toWholeNumber(values.price)],
    ['isFlashSale', values.isFlashSale ? true : undefined],
    ['soldCount', toWholeNumber(values.soldCount)],
    ['stock', toWholeNumber(values.stock)],
    ['variants', optionalText(values.variants)],
    ['commissionValue', toDecimal(values.commissionValue)],
    ['commissionUnit', values.commissionUnit === '' ? undefined : values.commissionUnit],
    ['note', optionalText(values.note)],
  ];
  return Object.fromEntries(entries.filter(([, value]) => value !== undefined));
};

export const snapshotOfProduct = (values: ProductFormValues): string => JSON.stringify(toProductInput(values));
