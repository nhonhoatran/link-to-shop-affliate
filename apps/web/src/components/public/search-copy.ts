export const SEARCH_COPY = {
  label: 'Tìm outfit, bộ sưu tập',
  resultsLabel: 'Từ khoá tìm kiếm',
  submit: 'Tìm kiếm',
  clear: 'Xoá tìm kiếm',
  title: 'Tìm kiếm',
  prompt: 'Nhập tên outfit, món đồ hoặc số outfit',
  promptMessage: 'Viết không dấu cũng được, ví dụ “ao so mi” hoặc “#15”.',
  outfitsHeading: 'Outfit',
  noResults: 'Không tìm thấy kết quả',
  tryAgain: 'Thử từ khoá khác, viết không dấu cũng được.',
  viewAllLooks: 'Xem tất cả outfit',
  // `collectionsLabel` is the admin setting; it is lower-cased because it sits mid-sentence.
  summary: (outfits: number, collections: number, q: string, collectionsLabel: string) =>
    `${outfits} outfit, ${collections} ${collectionsLabel.toLocaleLowerCase('vi')} cho “${q}”`,
  seeAllCollections: (total: number, collectionsLabel: string) =>
    `Xem tất cả ${total} ${collectionsLabel.toLocaleLowerCase('vi')}`,
  metaTitle: (q: string) => (q ? `Tìm kiếm: ${q}` : 'Tìm kiếm'),
} as const;
