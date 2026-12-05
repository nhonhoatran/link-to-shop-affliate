import { alertSeverityRank, type AlertSeverity, type AlertType, type SyncRunIssueDto, type SyncTab } from '@under30ss/shared';

export const outfitKey = (number: number): string => `#${number}`;

/** Label of an outfit the sync owns: taken from its Sheet key, which survives a number change or removal in the admin. */
export const outfitKeyOf = (record: { sheetSource?: { key?: string }; number?: number; slug: string }): string => {
  const code = /^sheet:outfit:(\d+)$/.exec(record.sheetSource?.key ?? '')?.[1];
  return code ? outfitKey(Number(code)) : record.number !== undefined ? outfitKey(record.number) : record.slug;
};

export const rowError = (tab: SyncTab, row: number, key: string, message: string): SyncRunIssueDto => ({ tab, row, key, code: 'sheet-row-error', severity: 'warning', message });
export const rowWarning = (tab: SyncTab, row: number, key: string, message: string): SyncRunIssueDto => ({ tab, row, key, code: 'sheet-row-warning', severity: 'warning', message });
export const rowInfo = (tab: SyncTab, row: number, key: string, message: string): SyncRunIssueDto => ({ tab, row, key, code: 'sheet-row-warning', severity: 'info', message });
export const typedIssue = (code: AlertType, severity: AlertSeverity, tab: SyncTab, row: number, key: string, message: string): SyncRunIssueDto => ({ tab, row, key, code, severity, message });

/**
 * An alert is identified by type + subject key, so several findings about one row must become one issue:
 * messages are joined and the most severe level wins.
 */
export const mergeIssues = (issues: SyncRunIssueDto[]): SyncRunIssueDto[] => {
  const merged = new Map<string, SyncRunIssueDto>();
  for (const issue of issues) {
    const id = `${issue.code}|${issue.tab}|${issue.key || `row-${issue.row}`}`;
    const kept = merged.get(id);
    if (!kept) merged.set(id, { ...issue });
    else {
      if (!kept.message.includes(issue.message)) kept.message = `${kept.message}; ${issue.message}`;
      if (alertSeverityRank(issue.severity) < alertSeverityRank(kept.severity)) kept.severity = issue.severity;
    }
  }
  return [...merged.values()];
};
