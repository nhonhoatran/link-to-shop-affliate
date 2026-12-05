import Link from 'next/link';
import type { AiJobDto } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { formatAdminDate } from '@/lib/format-admin-date';
import styles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import {
  AI_FEATURE_LABELS,
  AI_JOB_OUTFIT_DELETED,
  AI_JOB_STATUS_LABEL,
  AI_JOBS_EMPTY,
  AI_JOBS_NO_MATCH,
  formatDuration,
  summarizeError,
} from './ai-copy';
import { AiJobRowActions } from './ai-job-row-actions';

interface AiJobsTableProps {
  items: AiJobDto[];
  filtered: boolean;
  timeZone: string;
}

const subject = (job: AiJobDto) => {
  if (job.outfitId) {
    return job.outfitTitle !== null ? (
      <Link href={ADMIN_PATHS.outfitEdit(job.outfitId)} className={listStyles.titleLink}>
        {job.outfitTitle}
      </Link>
    ) : AI_JOB_OUTFIT_DELETED;
  }
  return job.attachmentCount > 0 ? `${job.attachmentCount} ảnh` : '';
};

export function AiJobsTable({ items, filtered, timeZone }: AiJobsTableProps) {
  return (
    <table className={listStyles.table} role="table">
      <caption className={styles.srOnly}>Lịch sử chạy AI</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">Thời điểm</th>
          <th scope="col" role="columnheader">Tính năng</th>
          <th scope="col" role="columnheader">Người chạy</th>
          <th scope="col" role="columnheader">Đối tượng</th>
          <th scope="col" role="columnheader">Trạng thái</th>
          <th scope="col" role="columnheader">Thời lượng</th>
          <th scope="col" role="columnheader">Lỗi</th>
          <th scope="col" role="columnheader">
            <span className={styles.srOnly}>Thao tác</span>
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {items.length === 0 ? (
          <tr role="row">
            <td colSpan={8} role="cell" className={listStyles.emptyRow}>
              {filtered ? AI_JOBS_NO_MATCH : AI_JOBS_EMPTY}
            </td>
          </tr>
        ) : (
          items.map((job) => (
            <tr key={job.id} role="row">
              <td role="cell" data-label="Thời điểm">{formatAdminDate(job.createdAt, timeZone, true)}</td>
              <td role="cell" data-label="Tính năng">{AI_FEATURE_LABELS[job.feature]}</td>
              <td role="cell" data-label="Người chạy">{job.createdBy ?? ''}</td>
              <td role="cell" data-label="Đối tượng">{subject(job)}</td>
              <td role="cell" data-label="Trạng thái">
                <span className={`${listStyles.badge} ${job.status === 'done' ? listStyles.badgeOk : ''}`}>
                  {AI_JOB_STATUS_LABEL[job.status]}
                </span>
              </td>
              <td role="cell" data-label="Thời lượng">{job.durationMs === null ? '' : formatDuration(job.durationMs)}</td>
              <td role="cell" data-label="Lỗi">{summarizeError(job.error)}</td>
              <td role="cell" data-label="">
                <AiJobRowActions id={job.id} feature={job.feature} status={job.status} createdAt={job.createdAt} timeZone={timeZone} />
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
