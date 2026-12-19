import type { CommissionUnit } from '@under30ss/shared';

export const PRODUCT_LIST_TITLE = 'Sản phẩm';
export const PRODUCT_ADD_LABEL = 'Thêm sản phẩm';
export const BACK_TO_LIST_LABEL = 'Quay lại danh sách';
export const EMPTY_FILTERED = 'Chưa có sản phẩm nào khớp.';
export const EMPTY_ALL = 'Chưa có sản phẩm nào. Thêm sản phẩm.';
export const FLASH_SALE_LABEL = 'Giá flash sale';
export const COMMISSION_UNKNOWN_UNIT = 'chưa rõ đơn vị';
export const OPEN_SHOP_LABEL = 'Mở trang bán';
export const openShopLabel = (name: string): string => `${OPEN_SHOP_LABEL}: ${name}`;
export const OPEN_IMAGE_LABEL = 'Mở ảnh';
export const CODE_HINT = 'Tự in hoa. Ví dụ: P01';
export const CODE_LOCKED_HINT = 'Mã SP không đổi được sau khi tạo';

export const COMMISSION_UNIT_OPTIONS: ReadonlyArray<{ value: '' | CommissionUnit; label: string }> = [
  { value: 'percent', label: 'Phần trăm (%)' },
  { value: 'vnd', label: 'VND (đồng)' },
  { value: '', label: 'Chưa xác minh' },
];

export const FLASH_SALE_FLAG_LABEL = 'Giá flash sale';

const withPropagation = (done: string, propagatedOutfits: number): string =>
  propagatedOutfits > 0 ? `${done}, đã cập nhật giá/link cho ${propagatedOutfits} outfit` : done;

export const productSavedMessage = (propagatedOutfits: number): string => withPropagation('Đã lưu sản phẩm', propagatedOutfits);
export const productCreatedMessage = (propagatedOutfits: number): string => withPropagation('Đã tạo sản phẩm', propagatedOutfits);

export const buildProductDeleteMessage = (name: string, usageCount: number): string =>
  [
    `Xoá sản phẩm "${name}"?`,
    usageCount > 0
      ? `Đang có ${usageCount} outfit dùng mã này. Các món trong outfit vẫn giữ dữ liệu đã chép (giá, link); chỉ danh mục không còn mã này.`
      : 'Chưa có outfit nào dùng mã này.',
  ].join(' ');
