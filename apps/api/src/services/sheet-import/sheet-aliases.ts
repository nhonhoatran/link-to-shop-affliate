import type { AliasTable } from './sheet-table';

const CODE_ALIASES = ['ma sp', 'ma san pham', 'ma', 'code', 'sku', 'id'] as const;

/** Tab "0. product". Add a header here when the real sheet uses another name. */
export const PRODUCT_ALIASES: AliasTable = {
  code: CODE_ALIASES,
  name: ['ten', 'ten sp', 'ten san pham', 'san pham', 'name'],
  affiliateUrl: ['link affiliate', 'link aff', 'affiliate', 'aff link', 'link'],
  imageUrl: ['anh', 'hinh', 'hinh anh', 'anh san pham', 'image'],
  price: ['gia', 'gia ban', 'gia hien hanh', 'price'],
  soldCount: ['da ban', 'so da ban', 'luot ban', 'sold'],
  stock: ['ton kho', 'ton', 'so luong ton', 'stock'],
  variants: ['bien the', 'mau', 'mau sac', 'variant', 'variants'],
  commission: ['hoa hong', 'commission'],
  note: ['ghi chu', 'note', 'luu y'],
  flashSale: ['flash sale', 'flashsale'],
};
export const PRODUCT_REQUIRED = ['code'] as const;

/** Tab "2. outfit_product". */
export const MAPPING_ALIASES: AliasTable = {
  outfitNumber: ['ma outfit', 'so outfit', 'outfit', 'id outfit'],
  productCode: CODE_ALIASES,
  variant: ['bien the', 'mau', 'mau sac', 'variant', 'variants'],
  order: ['thu tu', 'stt', 'order'],
  displayName: ['ten hien thi', 'ten tren lookbook', 'display name'],
  onLookbook: ['co tren lookbook', 'tren lookbook', 'hien tren lookbook', 'lookbook', 'hien thi'],
  side: ['ben', 'cot', 'side'],
  x: ['x'],
  y: ['y'],
};
export const MAPPING_REQUIRED = ['productCode'] as const;

/** Tab "1. outfit". Columns the Sheet fills by formula or the site does not use are listed so they are not reported as unknown. */
export const OUTFIT_ALIASES: AliasTable = {
  outfitNumber: ['ma outfit', 'so outfit', 'outfit', 'id outfit'],
  title: ['ten outfit', 'ten', 'title'],
  modelImage: ['anh mau', 'anh model', 'anh outfit'],
  pagePath: ['link trang du kien', 'link trang'],
  status: ['trang thai', 'status'],
  postedAt: ['ngay dang'],
  itemCount: ['so mon tu dem', 'so mon'],
  htmlVersion: ['ban html'],
  productList: ['danh sach san pham tu tra', 'danh sach san pham'],
};
export const OUTFIT_REQUIRED = ['outfitNumber', 'title', 'status'] as const;
