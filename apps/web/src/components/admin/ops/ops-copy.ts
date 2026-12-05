import { IMAGE_CHECK_ITEMS as SHARED_IMAGE_CHECK_ITEMS, type OpsStage, type OpsStepKey } from '@under30ss/shared';

export interface OpsStepCopy {
  /** Checklist label on the operations page. */
  label: string;
  /** Short status label (list badge, filters) once this is the furthest milestone. */
  stageLabel: string;
  /** What has to be true before checking it (from the SOP). */
  hint: string;
}

export const OPS_STEP_COPY: Record<OpsStepKey, OpsStepCopy> = {
  productsChecked: {
    label: 'Bước 1 · Nhập và kiểm tra sản phẩm',
    stageLabel: 'Đã kiểm sản phẩm',
    hint: 'Các món đề xuất có mã SP; dữ liệu chưa xác minh đã ghi rõ.',
  },
  outfitApproved: {
    label: 'Duyệt 1 · Chốt outfit',
    stageLabel: 'Duyệt 1',
    hint: 'Đã chốt mã SP, biến thể, thứ tự, tên hiển thị và các món có trên lookbook.',
  },
  imagesApproved: {
    label: 'Duyệt 2 · Duyệt ảnh',
    stageLabel: 'Duyệt 2',
    hint: 'Ảnh toàn thân, nửa thân, cận giày và ảnh thẻ khớp màu, phom, chi tiết của hàng thật.',
  },
  lookbookChecked: {
    label: 'Bước 4 · Dựng và kiểm tra lookbook',
    stageLabel: 'Đã kiểm lookbook',
    hint: 'X/Y đo trên ảnh cuối; đã xem desktop và điện thoại; đã xuất PNG 1080 × 1920.',
  },
  contentApproved: {
    label: 'Duyệt 3 · Duyệt bộ nội dung',
    stageLabel: 'Duyệt 3',
    hint: 'Trang, PNG, ảnh cận, caption có hook và hashtag, comment ghim đã được duyệt.',
  },
  urlVerified: {
    label: 'Bước 5 · Đã kiểm URL thật',
    stageLabel: 'Sẵn sàng đăng',
    hint: 'Outfit đang đăng; đã mở URL thật bằng phiên khách và kiểm từng thẻ, từng đích đến trên điện thoại.',
  },
  posted: {
    label: 'Bước 5 · Đã đăng TikTok',
    stageLabel: 'Đã đăng TikTok',
    hint: 'Đã bật nhãn nội dung do AI tạo và ghim comment sau khi trang đích hoạt động.',
  },
  metricsReviewed: {
    label: 'Bước 6 · Xác nhận sau khi đăng',
    stageLabel: 'Đã xem số liệu',
    hint: 'Đã kiểm bài và comment ghim, xem số liệu khi đến hạn.',
  },
};

export const OPS_STAGE_LABELS: Record<OpsStage, string> = {
  new: 'Mới',
  ...Object.fromEntries(Object.entries(OPS_STEP_COPY).map(([key, copy]) => [key, copy.stageLabel])),
} as Record<OpsStage, string>;

/** SOP: what to compare between the generated photo and the real product before approval 2. */
export const IMAGE_CHECK_ITEMS: readonly string[] = SHARED_IMAGE_CHECK_ITEMS.map((item) => item.label);

export const AUTO_CHECK_TITLE = 'Tự kiểm';
export const IMAGE_CHECK_TITLE = 'So ảnh với hàng thật trước khi duyệt';
export const ATTACHMENTS_TITLE = 'Luôn đính kèm';
export const PROMPTS_PANEL_TITLE = 'Prompt tạo ảnh';
export const PROMPT_FIELD_LABEL = 'Prompt';
export const COPY_PROMPT_LABEL = 'Sao chép prompt';
export const copyPromptLabel = (title: string): string => `${COPY_PROMPT_LABEL} ${title}`;
export const OPS_SUMMARY_TITLE = 'Thông tin outfit';
export const OPS_STATUS_LABELS = { published: 'Đã đăng', draft: 'Bản nháp' } as const;
export const OPS_NO_NUMBER = 'Chưa có số';
export const OPS_CONTENT_TITLE = 'Bộ nội dung đăng';
export const OPS_CONTENT_SAVED_MESSAGE = 'Đã lưu bộ nội dung đăng';
export const STEP_DONE_BADGE = 'Đã xong';
export const STEP_NOT_DONE_BADGE = 'Chưa xong';
export const STEP_BUTTON_LABELS = { saving: 'Đang lưu…', undo: 'Bỏ đánh dấu', done: 'Đánh dấu xong' } as const;
export const stepButtonName = (stepLabel: string, buttonLabel: string): string => `${buttonLabel} ${stepLabel}`;
export const SUGGEST_PINNED_LABEL = 'Gợi ý';
export const SUGGEST_PINNED_NEEDS_NUMBER = 'Đặt mã outfit để có gợi ý link';
export const AI_DRAFT_REPLACE_LABELS = { confirm: 'Thay', cancel: 'Giữ lại' } as const;
export const AI_DRAFT_KEPT_MESSAGE = 'Đã giữ nội dung hiện tại';
export const AI_DRAFT_BAD_RESULT = 'Kết quả AI không đọc được, hãy chạy lại';
export const aiReviewNote = (reason: string): string => `AI nhắc kiểm tra: ${reason}`;

export const AI_CONTENT_LABEL = 'Viết nháp bằng AI';
export const AI_CONTENT_APPLIED_MESSAGE = 'AI đã điền nháp, kiểm tra rồi bấm Lưu';
export const AI_CONTENT_CONFIRM = {
  title: 'Thay nội dung đang có?',
  message: 'Caption, hashtag và comment ghim đang có sẽ được thay bằng bản AI. Nội dung chỉ được lưu khi bấm Lưu.',
} as const;
export const AI_CONTENT_NO_LINK = 'Comment ghim chưa có link vì outfit chưa có số';
export const aiContentTooLongNote = (field: string, max: number): string => `${field} dài quá ${max} ký tự, hãy rút gọn trước khi Lưu`;
export const AI_CONTENT_FIELD_NAMES = { caption: 'Caption', hashtags: 'Hashtag', pinnedComment: 'Comment ghim' } as const;

export const AI_PROMPTS_LABEL = 'Điền prompt bằng AI';
export const AI_PROMPTS_APPLIED_MESSAGE = 'AI đã điền, kiểm tra rồi sao chép prompt';
export const AI_PROMPTS_CONFIRM = {
  title: 'Thay nội dung đang có?',
  message: 'Bối cảnh, chi tiết, tiêu điểm và mô tả món đang có sẽ được thay bằng bản AI.',
} as const;
export const AI_PROMPT_LINES_TITLE = 'Mô tả món (tiếng Anh)';
export const AI_PROMPT_LINES_HINT = 'Dùng trong mọi prompt trên trang. Để trống để dùng mô tả gốc.';
export const AI_PROMPT_LINE_RESET_LABEL = 'Dùng mô tả gốc';
export const aiPromptLineResetName = (item: string): string => `${AI_PROMPT_LINE_RESET_LABEL} ${item}`;
export const AI_IMAGE_CHECK_LABEL = 'AI kiểm ảnh';
export const AI_IMAGE_CHECK_NOTE = 'AI chỉ gợi ý. Duyệt 2 vẫn do người tick sau khi tự so ảnh.';
export const AI_IMAGE_CHECK_DONE_MESSAGE = 'AI đã kiểm xong, xem bảng bên dưới';
export const AI_IMAGE_CHECK_NEVER = 'Chưa chạy AI kiểm ảnh.';
export const AI_IMAGE_CHECK_LAST_RUN = 'Lần kiểm gần nhất:';
export const AI_IMAGE_UPLOADING_REASON = 'Đợi ảnh tải lên xong rồi bấm kiểm';
export const AI_IMAGE_UPLOAD_LABEL = 'Ảnh cần kiểm (không bắt buộc)';
export const aiImageUploadHint = (left: number): string =>
  `Kéo ảnh vào đây hoặc bấm để chọn. Không chọn ảnh nào thì AI kiểm ảnh người mẫu hiện tại. Còn chọn được ${left} ảnh.`;
export const AI_IMAGE_UPLOAD_FULL = 'Đã đủ số ảnh cho một lần kiểm. Bỏ bớt ảnh để chọn ảnh khác.';
export const aiImageRemoveLabel = (position: number): string => `Bỏ ảnh ${position}`;
export const aiImagePhotoAlt = (position: number): string => `Ảnh cần kiểm ${position}`;
export const AI_IMAGE_CHECK_CAPTION = 'Gợi ý của AI theo từng mục kiểm ảnh';
export const AI_IMAGE_CHECK_COLUMNS = { check: 'Mục kiểm', verdict: 'AI thấy', note: 'Ghi chú', items: 'Món liên quan' } as const;
export const AI_IMAGE_CHECK_VERDICT_LABELS = { pass: 'Đạt', doubt: 'Nghi ngờ', unknown: 'Không rõ' } as const;
export const AI_IMAGE_CHECK_WHOLE_OUTFIT = 'Cả bộ';
export const AI_IMAGE_CHECK_ITEM_GONE = 'Món đã ẩn hoặc đã xoá';
// The model photo may have changed since, so name it as it was at run time.
export const aiImageCheckSource = (uploaded: number): string => (uploaded > 0 ? `${uploaded} ảnh tải lên` : 'ảnh người mẫu lúc chạy kiểm');
export const MAPPING_COPY_LABEL = 'Sao chép mapping cho Sheet';
export const MAPPING_COPIED_MESSAGE = 'Đã sao chép mapping, dán vào tab outfit_product của Sheet';

export const LINK_CHECK_RUN_LABEL = 'Chạy kiểm tra đích đến';
export const LINK_CHECK_PENDING_LABEL = 'Đang kiểm tra…';
export const LINK_CHECK_NEVER = 'Chưa chạy kiểm tra đích đến.';
export const LINK_CHECK_DONE_MESSAGE = 'Đã kiểm tra xong đích đến';
export const LINK_CHECK_UNVERIFIED_NOTE =
  'Món chưa xác minh là shop chặn máy kiểm tra hoặc không trả lời kịp: cần người mở link bằng điện thoại.';
export const LINK_CHECK_COLUMNS = { item: 'Món', result: 'Kết quả', destination: 'Đích đến / mã HTTP', note: 'Ghi chú' } as const;
export const LINK_CHECK_ITEM_LABELS = { ok: 'Mở được', error: 'Lỗi', unverified: 'Chưa xác minh' } as const;
export const LINK_CHECK_PAGE_LABELS = { ok: 'trang khách mở được', error: 'trang khách lỗi', skipped: 'bỏ qua trang khách' } as const;
export const LINK_CHECK_NO_ITEMS = 'Không có món hiển thị nào có link để kiểm.';
