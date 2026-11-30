const VND_NUMBER = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

/** Whole dong as shown on product cards and the poster: 289000 → "289.000đ". */
export const formatVnd = (value: number): string => `${VND_NUMBER.format(value)}đ`;
