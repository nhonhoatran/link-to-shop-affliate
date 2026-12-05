import type { AiPromptFeature, DEFAULT_AI_LIMITS } from '@under30ss/shared';

export type AiLimitKey = keyof typeof DEFAULT_AI_LIMITS;

export const AI_DEFAULT_HINT = 'Để trống để dùng giá trị mặc định của hệ thống';

export const AI_FEATURE_TITLES: Record<AiPromptFeature, string> = {
  content: 'Viết nội dung outfit',
  imagePrompts: 'Gợi ý prompt ảnh',
  imageCheck: 'Kiểm tra ảnh',
  posterImport: 'Nhập từ poster',
};

export const AI_LIMIT_FIELDS: Record<AiLimitKey, { label: string; unit: string }> = {
  concurrency: { label: 'Số lần chạy AI cùng lúc', unit: 'lần' },
  maxQueued: { label: 'Số yêu cầu AI được xếp hàng chờ', unit: 'yêu cầu' },
  timeoutSeconds: { label: 'Thời gian tối đa mỗi lần chạy AI', unit: 'giây' },
  maxOutputKb: { label: 'Dung lượng kết quả tối đa', unit: 'KB' },
  maxImageMegapixels: { label: 'Độ phân giải tối đa mỗi ảnh gửi AI', unit: 'megapixel' },
  imageMaxEdge: { label: 'Cạnh dài tối đa của ảnh gửi AI', unit: 'px' },
  maxImagesPerJob: { label: 'Số ảnh tối đa mỗi lần chạy AI', unit: 'ảnh' },
  maxWaitMinutes: { label: 'Thời gian chờ tối đa khi máy chủ AI bận', unit: 'phút' },
  minFreeMemoryMb: { label: 'RAM trống tối thiểu để chạy', unit: 'MB' },
  posterBatchMax: { label: 'Số poster tối đa mỗi lần nhập', unit: 'poster' },
  attachmentRetentionDays: { label: 'Thời hạn giữ ảnh đính kèm', unit: 'ngày' },
  jobRetentionDays: { label: 'Thời hạn giữ lịch sử chạy AI', unit: 'ngày' },
  jobsPageSize: { label: 'Số dòng mỗi trang lịch sử chạy AI', unit: 'dòng' },
};
