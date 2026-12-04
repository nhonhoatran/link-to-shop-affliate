import type { CommissionUnit, SheetRowAction } from '@under30ss/shared';

export const PRODUCT_LIST_TITLE = 'Sản phẩm';
export const PRODUCT_ADD_LABEL = 'Thêm sản phẩm';
export const PRODUCT_IMPORT_LABEL = 'Nhập từ Sheet';
export const BACK_TO_LIST_LABEL = 'Quay lại danh sách';
export const EMPTY_FILTERED = 'Chưa có sản phẩm nào khớp.';
export const EMPTY_ALL = 'Chưa có sản phẩm nào. Thêm sản phẩm hoặc nhập từ Google Sheet.';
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

export const IMPORT_TITLE = 'Nhập từ Google Sheet';
export const IMPORT_KIND_OPTIONS = [
  { value: 'products', label: 'Sản phẩm (tab 0. product)' },
  { value: 'mapping', label: 'Mapping outfit (tab 2. outfit_product)' },
] as const;
export const IMPORT_TEXT_HINT =
  'Copy cả hàng tiêu đề rồi dán vào đây. Muốn giữ link ảnh trong ô IMAGE(): bật "Hiện công thức" (Ctrl + `) trong Sheet trước khi copy.';
export const IMPORT_FILE_HINT = 'Hoặc chọn tệp .csv, .tsv, .txt (xuất từ Sheet).';
export const IMPORT_EMPTY_TEXT = 'Dán dữ liệu từ Sheet hoặc chọn tệp trước.';
export const IMPORT_TOO_LONG = 'Dữ liệu quá dài, hãy tách thành nhiều lần nhập.';
export const IMPORT_FILE_UNREADABLE = 'Không đọc được tệp này.';
export const IMPORT_APPLIED_TOAST = 'Đã áp dụng dữ liệu từ Sheet';
export const OUTFIT_NUMBER_MAX_DIGITS = 6;
export const IMPORT_ROWS_SHOWN_MAX = 500;
export const importRowsRemaining = (remaining: number): string => `…còn ${remaining} hàng`;
export const IMPORT_APPLY_BLOCKED = {
  notPreviewed: 'Xem trước dữ liệu rồi mới áp dụng được.',
  stale: 'Dữ liệu đã đổi sau lần xem trước, hãy xem trước lại.',
  missingColumns: 'Thiếu cột bắt buộc nên chưa áp dụng được.',
  nothingToApply: 'Không có hàng nào để tạo mới hoặc cập nhật.',
  applied: 'Đã áp dụng. Muốn nhập tiếp, hãy xem trước dữ liệu mới.',
} as const;

export const SHEET_ACTION_LABELS: Record<SheetRowAction, string> = {
  create: 'Tạo mới',
  update: 'Cập nhật',
  unchanged: 'Không đổi',
  skip: 'Bỏ qua',
  error: 'Lỗi',
};

/** Field names the importer reports, in the words of the sheet and the forms. */
const SHEET_FIELD_LABELS: Record<string, string> = {
  code: 'Mã SP',
  name: 'Tên',
  affiliateUrl: 'Link affiliate',
  imageUrl: 'Ảnh shop',
  price: 'Giá',
  soldCount: 'Đã bán',
  stock: 'Tồn kho',
  variants: 'Biến thể',
  commission: 'Hoa hồng',
  commissionValue: 'Hoa hồng',
  commissionUnit: 'Đơn vị hoa hồng',
  note: 'Ghi chú',
  isFlashSale: 'Giá flash sale',
  flashSale: 'Giá flash sale',
  outfitNumber: 'Mã outfit',
  productCode: 'Mã SP',
  variant: 'Biến thể',
  order: 'Thứ tự',
  displayName: 'Tên hiển thị',
  onLookbook: 'Có trên lookbook',
  side: 'Bên',
  x: 'X',
  y: 'Y',
};
export const fieldLabel = (field: string): string => SHEET_FIELD_LABELS[field] ?? field;

export const IMPORT_GOOGLE_LABEL = 'Lấy từ Google Sheet';
export const IMPORT_GOOGLE_PENDING_LABEL = 'Đang lấy từ Sheet…';
export const IMPORT_GOOGLE_UNCONFIGURED_HINT = 'Chưa nối trực tiếp với Google Sheet: dán dữ liệu hoặc chọn tệp bên dưới.';
export const IMPORT_GOOGLE_SETTINGS_LINK = 'Nhập link Sheet và API key trong Cài đặt';
export const importGoogleRangeHint = (range: string): string => `Đọc trực tiếp tab "${range}" của Google Sheet, không cần dán.`;
export const IMPORT_GOOGLE_SOURCE_NOTE = 'Kết quả đọc trực tiếp từ Google Sheet; "Áp dụng" sẽ đọc lại Sheet.';
