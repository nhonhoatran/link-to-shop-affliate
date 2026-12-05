import { ALERT_SEVERITIES, MAX_SYNC_RUN_ISSUES, sheetTabHref, SYNC_TABS, type SheetLinksDto, type SyncRunDto } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { formatAdminDate } from '@/lib/format-admin-date';
import adminStyles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import { FormError } from '../field-error';
import { NO_ISSUES, RUN_TRIGGER_LABELS, SEVERITY_LABELS, TAB_LABELS } from './alerts-copy';
import { formatDuration, googleSheetHref, type SheetTabNames } from './alerts-format';
import type { RunDetailQuery } from './alerts-query';
import { SeverityTag } from './alert-row';
import { RunStatus, runKindText } from './sync-run-list';

const COUNT = new Intl.NumberFormat('vi-VN');
const COUNT_KEYS = [
  ['read', 'Đọc'],
  ['create', 'Tạo'],
  ['update', 'Sửa'],
  ['unchanged', 'Giữ nguyên'],
  ['skip', 'Bỏ qua'],
  ['error', 'Lỗi'],
] as const;

interface SyncRunDetailProps {
  run: SyncRunDto;
  query: RunDetailQuery;
  sheetLinks: SheetLinksDto | null;
  tabNames: SheetTabNames;
  timeZone: string;
}

export function SyncRunDetail({ run, query, sheetLinks, tabNames, timeZone }: SyncRunDetailProps) {
  const tabs = SYNC_TABS.filter((tab) => run.tabs[tab]);
  const issues = run.issues ?? [];
  const filtered = query.tab !== undefined || query.severity !== undefined;
  return (
    <div className={adminStyles.stack}>
      <p className={adminStyles.hint}>
        {runKindText(run)} · {RUN_TRIGGER_LABELS[run.trigger]} · bắt đầu{' '}
        <time dateTime={run.startedAt}>{formatAdminDate(run.startedAt, timeZone, true)}</time>
        {run.finishedAt ? ` · chạy ${formatDuration(run.startedAt, run.finishedAt)}` : ''} · <RunStatus run={run} />
      </p>
      <FormError message={run.error} />
      {tabs.length > 0 ? (
        <AdminPanel id="run-tabs" title="Số dòng theo tab">
          <table className={listStyles.table} role="table">
            <caption className={adminStyles.srOnly}>Số dòng theo tab</caption>
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Tab</th>
                {COUNT_KEYS.map(([key, label]) => (
                  <th key={key} scope="col" role="columnheader">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {tabs.map((tab) => (
                <tr key={tab} role="row">
                  <td role="cell" data-label="">{TAB_LABELS[tab]} <span className={adminStyles.hint}>(“{tabNames[tab]}”)</span></td>
                  {COUNT_KEYS.map(([key, label]) => (
                    <td key={key} role="cell" data-label={label}>{COUNT.format(run.tabs[tab]?.[key] ?? 0)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </AdminPanel>
      ) : null}
      <AdminPanel id="run-issues" title={`Vấn đề (${COUNT.format(run.issueCount)})`}>
        <form method="get" action={ADMIN_PATHS.alertRun(run.id)} role="search" className={listStyles.filters}>
          <AdminFormField id="run-filter-tab" label="Tab" compact>
            {(control) => (
              <select {...control} name="tab" defaultValue={query.tab ?? ''}>
                <option value="">Tất cả tab</option>
                {SYNC_TABS.map((tab) => <option key={tab} value={tab}>{TAB_LABELS[tab]}</option>)}
              </select>
            )}
          </AdminFormField>
          <AdminFormField id="run-filter-severity" label="Mức" compact>
            {(control) => (
              <select {...control} name="severity" defaultValue={query.severity ?? ''}>
                <option value="">Tất cả mức</option>
                {ALERT_SEVERITIES.map((severity) => <option key={severity} value={severity}>{SEVERITY_LABELS[severity]}</option>)}
              </select>
            )}
          </AdminFormField>
          <button type="submit" className={`${adminStyles.btn} ${adminStyles.btnSecondary}`}>
            Tìm
          </button>
        </form>
        {run.issueCount > MAX_SYNC_RUN_ISSUES ? (
          <p className={adminStyles.hint}>Chỉ lưu {COUNT.format(MAX_SYNC_RUN_ISSUES)} vấn đề đầu tiên của lượt chạy.</p>
        ) : null}
        <table className={listStyles.table} role="table">
          <caption className={adminStyles.srOnly}>Vấn đề của lượt chạy</caption>
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Mức</th>
              <th scope="col" role="columnheader">Tab và dòng</th>
              <th scope="col" role="columnheader">Nội dung</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {issues.length === 0 ? (
              <tr role="row">
                <td colSpan={3} role="cell" className={listStyles.emptyRow}>
                  {filtered ? 'Không có vấn đề nào khớp bộ lọc' : NO_ISSUES}
                </td>
              </tr>
            ) : (
              issues.map((issue, index) => {
                const href = googleSheetHref(sheetTabHref(sheetLinks, issue.tab, issue.row));
                const where = `${TAB_LABELS[issue.tab]}${issue.row > 0 ? `, dòng ${issue.row}` : ''}`;
                return (
                  <tr key={`${issue.tab}-${issue.row}-${index}`} role="row">
                    <td role="cell" data-label="Mức">
                      <SeverityTag severity={issue.severity} />
                    </td>
                    <td role="cell" data-label="Vị trí">
                      {where}
                      {issue.key ? <span className={adminStyles.hint}> · {issue.key}</span> : null}
                      {href ? (
                        <>
                          {' · '}
                          <a href={href} target="_blank" rel="noopener noreferrer">
                            Mở dòng trong Sheet
                          </a>
                        </>
                      ) : null}
                    </td>
                    <td role="cell" data-label="Nội dung">{issue.message}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </AdminPanel>
    </div>
  );
}
