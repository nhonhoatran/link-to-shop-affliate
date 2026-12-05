/** SOP: what to compare between the generated photo and the real product before approval 2. Keys are stable ids. */
export const IMAGE_CHECK_ITEMS = [
  { key: 'item-color', label: 'Màu từng món đúng màu đã chọn' },
  { key: 'garment-details', label: 'Cổ áo, tay áo, độ dài áo đúng sản phẩm' },
  { key: 'waistband', label: 'Quần có đỉa hay cạp chun (cạp chun thì không đeo thắt lưng)' },
  { key: 'belt-colors', label: 'Màu dây và màu khoá thắt lưng' },
  { key: 'fit', label: 'Form rộng hay ôm đúng mô tả shop' },
  { key: 'stray-marks', label: 'Không có chữ, logo, watermark lạ' },
] as const;

export type ImageCheckKey = (typeof IMAGE_CHECK_ITEMS)[number]['key'];
export const IMAGE_CHECK_KEYS = IMAGE_CHECK_ITEMS.map((item) => item.key) as [ImageCheckKey, ...ImageCheckKey[]];
