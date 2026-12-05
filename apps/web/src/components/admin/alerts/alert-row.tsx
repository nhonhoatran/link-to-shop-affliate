import Link from 'next/link';
import { SYNC_TABS, type AdminAlertDto, type AlertSeverity, type SyncTab } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { formatAdminDate } from '@/lib/format-admin-date';
import adminStyles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { StatusTag } from '../field-error';
import { SEVERITY_LABELS, sheetRowFix } from './alerts-copy';
import { adminInternalHref, googleSheetHref, type SheetTabNames } from './alerts-format';
import styles from './alerts.module.css';

interface OutfitRef {
  id: string;
  number?: number;
  title: string;
  status: string;
}

const isOutfitRef = (value: unknown): value is OutfitRef => {
  const ref = value as Partial<OutfitRef> | null;
  return typeof ref?.id === 'string' && typeof ref.title === 'string' && typeof ref.status === 'string';
};

/** Stock and price alerts list the outfits holding the product (`details.outfits`); anything else has none. */
export const outfitsOf = (alert: Pick<AdminAlertDto, 'details'>): OutfitRef[] => {
  const outfits = alert.details?.outfits;
  return Array.isArray(outfits) ? outfits.filter(isOutfitRef) : [];
};

const sheetTabOf = (tab: string | undefined): SyncTab | undefined => SYNC_TABS.find((value) => value === tab);

export function SeverityTag({ severity }: { severity: AlertSeverity }) {
  if (severity === 'info') return <span className={listStyles.badge}>{SEVERITY_LABELS.info}</span>;
  return <StatusTag tone={severity === 'critical' ? 'error' : 'warning'}>{SEVERITY_LABELS[severity]}</StatusTag>;
}

interface AlertRowProps {
  alert: AdminAlertDto;
  tabNames: SheetTabNames;
  timeZone: string;
}

/** What is wrong, how to fix it, and one click to the record or the Sheet row. Sheet text is rendered as text only. */
export function AlertRow({ alert, tabNames, timeZone }: AlertRowProps) {
  const { subject } = alert;
  const tab = sheetTabOf(subject.tab);
  const fix = alert.hint ?? (tab ? sheetRowFix(tabNames[tab], subject.row) : undefined);
  const outfits = outfitsOf(alert);
  const href = adminInternalHref(alert.href);
  const sheetRowHref = googleSheetHref(alert.sheetRowHref);
  return (
    <tr role="row">
      <td role="cell" data-label="Mức">
        <SeverityTag severity={alert.severity} />
      </td>
      <td role="cell" data-label="">
        <p className={styles.message}>{alert.message}</p>
        {fix ? <p className={`${styles.detail} ${adminStyles.hint}`}>Cách sửa: {fix}</p> : null}
        {outfits.length > 0 ? (
          <>
            <p className={`${styles.detail} ${adminStyles.hint}`}>Nằm trong {outfits.length} outfit:</p>
            <ul className={styles.outfits}>
              {outfits.map((outfit) => (
                <li key={outfit.id}>
                  <Link href={ADMIN_PATHS.outfitEdit(outfit.id)}>
                    {outfit.number !== undefined ? `#${outfit.number} ` : ''}
                    {outfit.title}
                  </Link>{' '}
                  <span className={`${listStyles.badge} ${outfit.status === 'published' ? listStyles.badgeOk : ''}`}>
                    {outfit.status === 'published' ? 'Đã đăng' : 'Bản nháp'}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </td>
      <td role="cell" data-label="Đối tượng">
        {href ? <Link href={href}>{subject.label}</Link> : <span>{subject.label}</span>}
        {tab ? (
          <span className={adminStyles.hint}>
            {' '}
            (tab “{tabNames[tab]}”{subject.row ? `, dòng ${subject.row}` : ''})
          </span>
        ) : null}
        {sheetRowHref ? (
          <div className={styles.links}>
            <a href={sheetRowHref} target="_blank" rel="noopener noreferrer">
              Mở dòng trong Sheet
            </a>
          </div>
        ) : null}
      </td>
      <td role="cell" data-label="" className={adminStyles.hint}>
        <span className={styles.nowrap}>
          Lần đầu: <time dateTime={alert.firstSeenAt}>{formatAdminDate(alert.firstSeenAt, timeZone, true)}</time>
        </span>
        <br />
        <span className={styles.nowrap}>
          {alert.resolvedAt ? 'Đã tự hết: ' : 'Lần cuối: '}
          <time dateTime={alert.resolvedAt ?? alert.lastSeenAt}>{formatAdminDate(alert.resolvedAt ?? alert.lastSeenAt, timeZone, true)}</time>
        </span>
      </td>
    </tr>
  );
}
