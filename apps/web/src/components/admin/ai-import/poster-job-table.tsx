import Image from 'next/image';
import Link from 'next/link';
import type { AiJobStatus, PosterImportListItemDto } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { formatAdminDate } from '@/lib/format-admin-date';
import styles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { AiJobRowActions } from '../ai/ai-job-row-actions';
import { summarizeError } from '../ai/ai-copy';
import {
  POSTER_LIST_EMPTY,
  POSTER_LIST_NO_MATCH,
  POSTER_REVIEW_LABEL,
  POSTER_ROW_NO_NAME,
  POSTER_STATUS_LABEL,
  POSTER_THUMB_GONE,
  OPEN_COLLECTION_LABEL,
  OPEN_OUTFIT_LABEL,
  posterItemCount,
  posterReasonCount,
} from './ai-import-copy';

interface PosterJobTableProps {
  items: PosterImportListItemDto[];
  filtered: boolean;
  timeZone: string;
}

const JOB_STATUS: Partial<Record<PosterImportListItemDto['status'], AiJobStatus>> = {
  pending: 'pending',
  running: 'running',
  failed: 'failed',
  cancelled: 'cancelled',
};

const COLUMNS = 7;

function RowActions({ item, timeZone }: { item: PosterImportListItemDto; timeZone: string }) {
  const name = item.filename ?? POSTER_ROW_NO_NAME;
  const jobStatus = JOB_STATUS[item.status];
  const link = `${styles.btn} ${styles.btnSecondary}`;
  // Its own error and status lines sit under the buttons, as on the AI history page.
  if (jobStatus) {
    return <AiJobRowActions id={item.jobId} feature="posterImport" status={jobStatus} createdAt={item.createdAt} timeZone={timeZone} />;
  }
  return (
    <div className={styles.btnGroup}>
      {item.status === 'review' ? (
        <Link href={ADMIN_PATHS.aiImportReview(item.jobId)} className={link} aria-label={`${POSTER_REVIEW_LABEL}: ${name}`}>
          {POSTER_REVIEW_LABEL}
        </Link>
      ) : null}
      {item.status === 'created' && item.adminOutfitPath ? (
        <Link href={item.adminOutfitPath} className={link} aria-label={`${OPEN_OUTFIT_LABEL}: ${name}`}>
          {OPEN_OUTFIT_LABEL}
        </Link>
      ) : null}
      {item.status === 'created' && item.adminCollectionPath ? (
        <Link href={item.adminCollectionPath} className={link} aria-label={`${OPEN_COLLECTION_LABEL}: ${name}`}>
          {OPEN_COLLECTION_LABEL}
        </Link>
      ) : null}
    </div>
  );
}

export function PosterJobTable({ items, filtered, timeZone }: PosterJobTableProps) {
  return (
    <table className={listStyles.table} role="table">
      <caption className={styles.srOnly}>Poster đang nhập bằng AI</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader"><span className={styles.srOnly}>Ảnh</span></th>
          <th scope="col" role="columnheader">Tên tệp</th>
          <th scope="col" role="columnheader">Trạng thái</th>
          <th scope="col" role="columnheader">Kết quả</th>
          <th scope="col" role="columnheader">Ghi chú</th>
          <th scope="col" role="columnheader">Thời điểm</th>
          <th scope="col" role="columnheader"><span className={styles.srOnly}>Thao tác</span></th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {items.length === 0 ? (
          <tr role="row">
            <td colSpan={COLUMNS} role="cell" className={listStyles.emptyRow}>
              {filtered ? POSTER_LIST_NO_MATCH : POSTER_LIST_EMPTY}
            </td>
          </tr>
        ) : (
          items.map((item) => (
            <tr key={item.jobId} role="row" className={listStyles.rowWithThumb}>
              <td role="cell" className={listStyles.cellThumb} data-label="">
                {item.thumbnailPath ? (
                  <div className={listStyles.thumb}>
                    <Image src={item.thumbnailPath} alt="" fill sizes="48px" unoptimized />
                  </div>
                ) : (
                  <span className={styles.hint}>{POSTER_THUMB_GONE}</span>
                )}
              </td>
              <td role="cell" data-label="Tên tệp">
                {item.status === 'review' || item.status === 'created' ? (
                  <Link href={ADMIN_PATHS.aiImportReview(item.jobId)} className={listStyles.titleLink}>
                    {item.filename ?? POSTER_ROW_NO_NAME}
                  </Link>
                ) : (
                  (item.filename ?? POSTER_ROW_NO_NAME)
                )}
              </td>
              <td role="cell" data-label="Trạng thái">
                <span className={`${listStyles.badge} ${item.status === 'created' ? listStyles.badgeOk : ''}`}>
                  {POSTER_STATUS_LABEL[item.status]}
                </span>
              </td>
              <td role="cell" data-label="Kết quả">
                {[posterItemCount(item.itemCount), posterReasonCount(item.reviewReasonCount)].filter(Boolean).join(' · ')}
              </td>
              <td role="cell" data-label="Ghi chú">
                {[...item.warnings, summarizeError(item.error)].filter(Boolean).join(' · ')}
              </td>
              <td role="cell" data-label="Thời điểm">{formatAdminDate(item.createdAt, timeZone, true)}</td>
              <td role="cell" data-label="">
                <RowActions item={item} timeZone={timeZone} />
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
