import {
  adminSheetSyncSettingsSchema,
  DEFAULT_SHEET_SYNC_SETTINGS,
  type RemovedRowAction,
  type SheetSyncSettings,
} from '@under30ss/shared';

export type SheetSyncNumberKey = {
  [K in keyof SheetSyncSettings]: SheetSyncSettings[K] extends number ? K : never;
}[keyof SheetSyncSettings];

export type SheetSyncWordListKey = 'publishStatusWords' | 'virtualStockKeywords';

interface NumberFieldCopy {
  label: string;
  unit: string;
  hint?: string;
}

export const SHEET_SYNC_NUMBER_FIELDS: Record<SheetSyncNumberKey, NumberFieldCopy> = {
  syncIntervalMinutes: { label: 'Đồng bộ lại sau mỗi', unit: 'phút', hint: 'Cứ sau khoảng này hệ thống đọc lại Sheet một lần.' },
  maxUnpublishPerRun: {
    label: 'Chuyển về bản nháp tối đa mỗi lượt',
    unit: 'outfit và bộ sưu tập',
    hint: 'Lượt nào cần chuyển nhiều hơn thì không chuyển cái nào và báo để kiểm tra lại Sheet.',
  },
  maxImageFetchesPerRun: { label: 'Tải ảnh tối đa mỗi lượt', unit: 'ảnh', hint: 'Ảnh còn lại được tải ở các lượt sau.' },
  imageRetryHours: { label: 'Ảnh tải lỗi thì thử lại sau', unit: 'giờ' },
  dailyReportHour: { label: 'Chạy báo cáo lúc', unit: 'giờ', hint: 'Giờ trong ngày, 0 là nửa đêm.' },
  healthCheckDelayMs: {
    label: 'Nghỉ giữa 2 lần kiểm',
    unit: 'mili giây',
    hint: '1 giây = 1.000 mili giây. Nghỉ lâu hơn thì TikTok ít chặn hơn nhưng kiểm lâu xong hơn.',
  },
  deadAfterFailedDays: { label: 'Báo link chết sau', unit: 'ngày lỗi liên tiếp' },
  lowStockThreshold: { label: 'Báo sắp hết hàng khi tồn kho còn', unit: 'sản phẩm trở xuống' },
  virtualStockThreshold: { label: 'Tồn kho được coi là số ảo', unit: 'sản phẩm trở lên' },
  priceChangeAlertPercent: { label: 'Báo khi giá thay đổi từ', unit: '%' },
  snapshotRetentionDays: {
    label: 'Giữ số liệu hằng ngày của sản phẩm',
    unit: 'ngày',
    hint: 'Áp dụng cho cả số liệu sản phẩm lẫn báo cáo hằng ngày: cái nào cũ hơn số ngày này thì tự xoá.',
  },
  resolvedAlertRetentionDays: { label: 'Giữ cảnh báo đã hết', unit: 'ngày' },
  syncRunRetentionDays: { label: 'Giữ lịch sử đồng bộ', unit: 'ngày' },
};

export const SHEET_SYNC_NUMBER_KEYS = Object.keys(SHEET_SYNC_NUMBER_FIELDS) as SheetSyncNumberKey[];

export const isSheetSyncNumberKey = (key: string): key is SheetSyncNumberKey => key in SHEET_SYNC_NUMBER_FIELDS;

/** Allowed range, read from the shared schema so the form never drifts from the API. */
export const sheetSyncNumberRange = (key: SheetSyncNumberKey): [number, number] => {
  const schema = adminSheetSyncSettingsSchema.shape[key];
  return [schema.minValue ?? 0, schema.maxValue ?? 0];
};

// The shared schema caps each word list at 10 but does not export the number; a test guards the two against drift.
export const SHEET_SYNC_MAX_WORDS = 10;

export const sheetSyncWordMaxLength = (key: SheetSyncWordListKey): number => adminSheetSyncSettingsSchema.shape[key].element.maxLength ?? 0;

export const formatNumber = (value: number): string => value.toLocaleString('vi-VN');

export const SHEET_SYNC_BLANK_HINT = 'Để trống để dùng giá trị mặc định của hệ thống';

export const REMOVED_ROW_ACTION_LABELS: Record<RemovedRowAction, string> = {
  draft: 'Chuyển về bản nháp',
  keep: 'Giữ nguyên',
};

const quoted = (words: readonly string[]): string => words.map((word) => `“${word}”`).join(', ');

export const WORD_LIST_COPY: Record<SheetSyncWordListKey, { title: string; hint: string; item: string; add: string }> = {
  publishStatusWords: {
    title: 'Chữ trong cột “Trạng thái” nghĩa là đã đăng',
    hint: `Dòng có đúng một trong các chữ này thì được đăng lên web, chữ khác là bản nháp. Không phân biệt hoa thường, dấu và khoảng trắng thừa. Mặc định: ${quoted(DEFAULT_SHEET_SYNC_SETTINGS.publishStatusWords)}.`,
    item: 'Chữ đã đăng',
    add: 'Thêm chữ đã đăng',
  },
  virtualStockKeywords: {
    title: 'Ghi chú chứa chữ này thì coi tồn kho là số ảo',
    hint: `Có thể để trống danh sách. Mặc định: ${quoted(DEFAULT_SHEET_SYNC_SETTINGS.virtualStockKeywords)}.`,
    item: 'Chữ trong ghi chú',
    add: 'Thêm chữ cho ghi chú',
  },
};
