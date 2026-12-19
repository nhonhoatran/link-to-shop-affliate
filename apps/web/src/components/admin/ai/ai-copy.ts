import type { AiJobWaitReason } from '@under30ss/shared';

export const AI_WAIT_REASON_TEXT: Record<AiJobWaitReason, string> = {
  low_memory: 'Máy chủ đang thiếu RAM, sẽ tự chạy lại',
  busy: 'Máy chạy AI đang bận, sẽ tự chạy khi tới lượt',
};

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

export const pendingLabel = (position: number | null): string =>
  position ? `Đang chờ (thứ ${position} trong hàng)…` : 'Đang chờ…';

export const runningLabel = (elapsedMs: number | null): string =>
  `AI đang làm… ${formatElapsed(elapsedMs ?? 0)}`;
