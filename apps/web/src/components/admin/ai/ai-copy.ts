import type { AiFeature, AiJobDto, AiJobStatus, AiJobWaitReason } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { AI_FEATURE_TITLES } from '../settings/settings-ai-copy';

export const AI_FEATURE_LABELS: Record<AiFeature, string> = { ...AI_FEATURE_TITLES, connectionTest: 'Kiểm tra kết nối' };

export const AI_JOB_STATUS_LABEL: Record<AiJobStatus, string> = {
  pending: 'Đang chờ',
  running: 'Đang chạy',
  done: 'Xong',
  failed: 'Lỗi',
  cancelled: 'Đã huỷ',
};

export const AI_WAIT_REASON_TEXT: Record<AiJobWaitReason, string> = {
  low_memory: 'Máy chủ đang thiếu RAM, sẽ tự chạy lại',
  busy: 'Máy chạy AI đang bận, sẽ tự chạy khi tới lượt',
};

export const AI_SETTINGS_HREF = `${ADMIN_PATHS.settings}?tab=ai`;
export const AI_SETTINGS_LINK_LABEL = 'Mở Cài đặt › AI';
export const AI_CANCEL_LABEL = 'Huỷ';
export const AI_RETRY_LABEL = 'Chạy lại';
export const AI_DONE_MESSAGE = 'AI đã chạy xong';
export const AI_CANCELLED_MESSAGE = 'Đã huỷ lần chạy AI';

export const AI_DISABLED_REASON = {
  noKey: 'Chưa nhập API key cho AI.',
  noWorker: 'Chưa cấu hình máy chạy AI.',
  featureOff: 'Tính năng này đang tắt.',
  unknown: 'Chưa đọc được trạng thái AI, hãy tải lại trang.',
} as const;

export const formatElapsed = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export const formatDuration = (ms: number): string => {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  return minutes > 0 ? `${minutes} phút ${total % 60} giây` : `${total} giây`;
};

export const pendingLabel = (position: number | null): string =>
  position ? `Đang chờ (thứ ${position} trong hàng)…` : 'Đang chờ…';

export const runningLabel = (elapsedMs: number | null): string =>
  `AI đang làm… ${formatElapsed(elapsedMs ?? 0)}`;

export const AI_JOBS_PAGE_TITLE = 'Lịch sử AI';
export const AI_JOBS_EMPTY = 'Chưa có lần chạy AI nào.';
export const AI_JOBS_NO_MATCH = 'Không có lần chạy AI nào khớp bộ lọc.';
export const AI_JOBS_ERROR_MAX = 120;
export const AI_JOB_OUTFIT_DELETED = 'Outfit đã xoá';

export const summarizeError = (error: AiJobDto['error']): string =>
  !error ? '' : error.length > AI_JOBS_ERROR_MAX ? `${error.slice(0, AI_JOBS_ERROR_MAX)}…` : error;
