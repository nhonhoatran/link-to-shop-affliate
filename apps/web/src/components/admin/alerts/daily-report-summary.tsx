import Link from 'next/link';
import type { DailyReportResponse, DailyReportTotalsDto } from '@under30ss/shared';
import { formatVnd } from '@/lib/format-vnd';
import { formatAdminDate } from '@/lib/format-admin-date';
import adminStyles from '../admin.module.css';
import overviewStyles from '../overview/overview.module.css';
import { POTENTIAL_COMMISSION_LABEL } from './alerts-copy';
import styles from './alerts.module.css';

const COUNT = new Intl.NumberFormat('vi-VN');

/** `YYYY-MM-DD` is already a day in the admin zone, so it is reordered, not converted (a Date would shift it). */
const formatDay = (date: string): string => {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
};

interface DailyReportSummaryProps {
  data: DailyReportResponse;
  hrefForDate: (date: string) => string;
  timeZone: string;
}

const cards = (totals: DailyReportTotalsDto) => [
  { label: 'Lượt bán tăng', value: `+${COUNT.format(totals.soldDelta)}` },
  { label: POTENTIAL_COMMISSION_LABEL, value: formatVnd(totals.potentialCommission) },
  { label: 'Sản phẩm tăng giá', value: COUNT.format(totals.priceUp) },
  { label: 'Sản phẩm giảm giá', value: COUNT.format(totals.priceDown) },
  { label: 'Hết hàng', value: COUNT.format(totals.outOfStock) },
  { label: 'Sắp hết hàng', value: COUNT.format(totals.lowStock) },
  { label: 'Link chưa xác minh', value: COUNT.format(totals.unverifiedLinks), hint: 'Shop chặn kiểm tra tự động; không tính là link chết' },
];

/** Day picker (previous/next report) and the totals of the shown day. */
export function DailyReportSummary({ data, hrefForDate, timeZone }: DailyReportSummaryProps) {
  const { report, prevDate, nextDate } = data;
  return (
    <>
      <nav aria-label="Chọn ngày báo cáo" className={styles.dateNav}>
        {prevDate ? (
          <Link href={hrefForDate(prevDate)} className={`${adminStyles.btn} ${adminStyles.btnSecondary}`} rel="prev">
            ‹ Ngày trước
          </Link>
        ) : (
          <span />
        )}
        {report ? (
          <strong aria-current="page">
            Báo cáo ngày {formatDay(report.date)}
            {report.comparedTo ? <span className={adminStyles.hint}> (so với {formatDay(report.comparedTo)})</span> : null}
          </strong>
        ) : null}
        {nextDate ? (
          <Link href={hrefForDate(nextDate)} className={`${adminStyles.btn} ${adminStyles.btnSecondary}`} rel="next">
            Ngày sau ›
          </Link>
        ) : (
          <span />
        )}
      </nav>
      {report ? (
        <>
          <section aria-label="Tổng kết trong ngày" className={overviewStyles.kpiGrid}>
            {cards(report.totals).map((card) => (
              <div key={card.label} className={`${adminStyles.panel} ${overviewStyles.kpi}`}>
                <span className={overviewStyles.kpiLabel}>{card.label}</span>
                <strong className={overviewStyles.kpiValue}>{card.value}</strong>
                {card.hint ? <span className={overviewStyles.kpiHint}>{card.hint}</span> : null}
              </div>
            ))}
          </section>
          <p className={adminStyles.hint}>
            Tạo lúc <time dateTime={report.generatedAt}>{formatAdminDate(report.generatedAt, timeZone, true)}</time>. Lượt bán là số bán
            toàn shop, không phải đơn qua link của mình.
          </p>
        </>
      ) : null}
    </>
  );
}
