import type { AlertGroup, AlertSeverity, AlertState, DailyReportSort, SyncRunKind, SyncRunStatus, SyncRunTrigger, SyncTab } from '@under30ss/shared';
import type { AlertsView } from './alerts-query';

export const ALERTS_PAGE_TITLE = 'Thống kê & cảnh báo';

export const VIEW_LABELS: Record<AlertsView, string> = {
  alerts: 'Cảnh báo',
  daily: 'Báo cáo ngày',
  runs: 'Lịch sử đồng bộ',
};

export const GROUP_LABELS: Record<AlertGroup, string> = {
  'sheet-data': 'Dữ liệu Sheet',
  'link-image': 'Link & ảnh',
  'price-sales': 'Giá & lượt bán',
  stock: 'Tồn kho',
};

export const SEVERITY_LABELS: Record<AlertSeverity, string> = {
  critical: 'Nghiêm trọng',
  warning: 'Cảnh báo',
  info: 'Thông tin',
};

export const STATE_LABELS: Record<AlertState, string> = { open: 'Đang mở', resolved: 'Đã tự hết' };

export const RUN_STATUS_LABELS: Record<SyncRunStatus, string> = {
  running: 'Đang chạy',
  ok: 'Thành công',
  partial: 'Xong, có dòng bị bỏ qua',
  failed: 'Thất bại',
  'dry-run': 'Chạy thử xong',
};

export const RUN_KIND_LABELS: Record<SyncRunKind, string> = { sync: 'Đồng bộ Sheet', daily: 'Báo cáo ngày' };
export const RUN_TRIGGER_LABELS: Record<SyncRunTrigger, string> = { schedule: 'Tự động', manual: 'Chạy tay' };

/** Short names of the Sheet tabs in this admin; the Sheet's own tab titles come from the Google Sheet settings. */
export const TAB_LABELS: Record<SyncTab, string> = {
  product: 'Sản phẩm',
  outfit: 'Outfit',
  outfitProduct: 'Món trong outfit',
  collection: 'Bộ sưu tập',
  collectionOutfit: 'Outfit trong bộ sưu tập',
};

export const SORT_LABELS: Record<DailyReportSort, string> = { soldDelta: 'Đã bán', priceChange: 'Giá', code: 'Mã' };

export const POTENTIAL_COMMISSION_LABEL = 'Hoa hồng tiềm năng (ước tính theo số bán toàn shop)';
export const UNKNOWN_COMMISSION_UNIT = 'chưa rõ đơn vị';

export const RUN_NOW_LABEL = 'Chạy ngay';
export const DRY_RUN_LABEL = 'Chạy thử (không ghi)';
export const DAILY_RUN_LABEL = 'Chạy báo cáo ngày ngay';
export const RUNNING_LABEL = 'Đang chạy…';
export const DAILY_RUN_NOTE =
  'Chạy báo cáo ngày bây giờ sẽ tính là báo cáo của hôm nay; lượt tự động theo giờ của hôm nay sẽ bỏ qua.';
export const RUN_STARTED_MESSAGE = 'Đã bắt đầu lượt chạy. Trang tự làm mới tới khi xong.';

export const NOTHING_TO_FIX = 'Không có gì cần xử lý';
export const NO_MATCHING_ALERTS = 'Không có cảnh báo nào khớp bộ lọc';
export const NO_DAILY_REPORT = 'Chưa có báo cáo ngày nào. Báo cáo được tạo ở lượt chạy hằng ngày.';
export const NO_RUNS = 'Chưa có lượt chạy nào';
export const NO_MATCHING_RUNS = 'Không có lượt chạy nào khớp bộ lọc';
export const NO_ISSUES = 'Lượt chạy này không có vấn đề nào';
export const STATUS_UNAVAILABLE = 'Chưa đọc được trạng thái đồng bộ tự động. Tải lại trang sau ít phút.';

export const navBadgeLabel = (count: number): string => `${count} cảnh báo cần xử lý`;

// Display bound of the nav badge so it fits the collapsed rail; the spoken label keeps the real number.
const NAV_BADGE_MAX = 99;
export const navBadgeText = (count: number): string => (count > NAV_BADGE_MAX ? `${NAV_BADGE_MAX}+` : String(count));

export const PAGE_PAST_END = 'Trang này không có mục nào';
export const BACK_TO_FIRST_PAGE = 'Về trang 1';

export const sheetRowFix = (tabName: string, row: number | undefined): string =>
  row && row > 0
    ? `Mở Sheet tab “${tabName}”, dòng ${row}, sửa theo nội dung bên trên rồi chờ lượt đồng bộ sau.`
    : `Mở Sheet tab “${tabName}”, sửa theo nội dung bên trên rồi chờ lượt đồng bộ sau.`;
