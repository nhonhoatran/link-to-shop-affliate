import type { ProductInput } from '@under30ss/shared';
import { formatVnd } from '@/lib/format-vnd';
import { COMMISSION_UNKNOWN_UNIT } from './product-copy';

const NUMBER = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

/** "10%", "15.000đ", or the bare number flagged as unit-less; empty when no commission is stored. */
export const formatCommission = ({
  commissionValue,
  commissionUnit,
}: Pick<ProductInput, 'commissionValue' | 'commissionUnit'>): string => {
  if (commissionValue === undefined) return '';
  if (commissionUnit === 'percent') return `${NUMBER.format(commissionValue)}%`;
  if (commissionUnit === 'vnd') return formatVnd(commissionValue);
  return `${NUMBER.format(commissionValue)} (${COMMISSION_UNKNOWN_UNIT})`;
};
