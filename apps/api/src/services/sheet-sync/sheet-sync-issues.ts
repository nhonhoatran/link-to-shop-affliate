import type { SheetImportRowResult, SyncRunIssueDto, SyncTab } from '@under30ss/shared';
import type { AlertCandidate } from '../alerts/ops-alert-service';

/** Rows that failed are warnings; notes on rows that went through, and skipped rows, are info. */
export const rowResultsToIssues = (tab: SyncTab, rows: SheetImportRowResult[]): SyncRunIssueDto[] =>
  rows.flatMap((row): SyncRunIssueDto[] => {
    if (row.action !== 'error' && row.messages.length === 0) return [];
    const failed = row.action === 'error';
    return [
      {
        tab,
        row: row.row,
        key: row.key,
        code: failed ? 'sheet-row-error' : 'sheet-row-warning',
        severity: failed ? 'warning' : 'info',
        message: row.messages.join('; ') || 'Dòng không đọc được',
      },
    ];
  });

export const issueToCandidate = (issue: SyncRunIssueDto): AlertCandidate => ({
  type: issue.code,
  severity: issue.severity,
  subject: { kind: 'sheet-row', key: issue.key, label: issue.key || `Dòng ${issue.row}`, tab: issue.tab, row: issue.row },
  message: issue.message,
});
