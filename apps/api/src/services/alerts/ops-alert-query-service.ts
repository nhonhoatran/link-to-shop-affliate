import { ALERT_GROUPS, ALERT_SEVERITIES, type AdminAlertListResponse, type AlertCountsDto, type AlertGroup, type AlertListQuery, type AlertSeverity, alertListQuerySchema } from '@under30ss/shared';
import type { z } from 'zod';
import type { Env } from '../../config/env-config';
import { searchTextFilter } from '../../lib/mongo-query-helpers';
import { OpsAlertModel, type OpsAlertRecord } from '../../models/ops-alert-model';
import { loadSheetLinks } from '../sheet-sync/sheet-tab-links';
import { resolveAlertHrefs, toAdminAlertDto } from './ops-alert-mapper';

export const parseAlertListQuery = (raw: unknown): z.output<typeof alertListQuerySchema> => alertListQuerySchema.parse(raw as AlertListQuery);

const buildFilter = (query: z.output<typeof alertListQuerySchema>): Record<string, unknown> => {
  const filter: Record<string, unknown> = { resolvedAt: query.state === 'open' ? null : { $ne: null } };
  if (query.group) filter.group = query.group;
  if (query.severity) filter.severity = query.severity;
  const search = searchTextFilter(query.q);
  return search ? { ...filter, ...search } : filter;
};

/** Critical first, then most recently seen; the order is the index order, so deep pages stay cheap. */
export const listAlerts = async (query: z.output<typeof alertListQuerySchema>, env: Pick<Env, 'ADMIN_PAGE_SIZE_DEFAULT' | 'ADMIN_PAGE_SIZE_MAX'>): Promise<AdminAlertListResponse> => {
  const size = Math.min(query.size ?? env.ADMIN_PAGE_SIZE_DEFAULT, env.ADMIN_PAGE_SIZE_MAX);
  const filter = buildFilter(query);
  const [records, total] = await Promise.all([
    OpsAlertModel.find(filter)
      .sort({ severityRank: 1, lastSeenAt: -1, _id: 1 })
      .skip((query.page - 1) * size)
      .limit(size)
      .lean<OpsAlertRecord[]>(),
    OpsAlertModel.countDocuments(filter),
  ]);
  const [hrefs, sheetLinks] = await Promise.all([resolveAlertHrefs(records), records.some(({ subject }) => subject.kind === 'sheet-row') ? loadSheetLinks() : null]);
  return { items: records.map((record) => toAdminAlertDto(record, hrefs.get(String(record._id)), sheetLinks)), total, page: query.page, size };
};

const zeroed = <K extends string>(keys: readonly K[]): Record<K, number> => Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;

export const countOpenAlerts = async (): Promise<AlertCountsDto> => {
  const [bySeverity, byGroup] = await Promise.all([
    OpsAlertModel.aggregate<{ _id: AlertSeverity; count: number }>([{ $match: { resolvedAt: null } }, { $group: { _id: '$severity', count: { $sum: 1 } } }]),
    OpsAlertModel.aggregate<{ _id: AlertGroup; count: number }>([{ $match: { resolvedAt: null } }, { $group: { _id: '$group', count: { $sum: 1 } } }]),
  ]);
  const counts: AlertCountsDto = { open: zeroed(ALERT_SEVERITIES), byGroup: zeroed(ALERT_GROUPS) };
  for (const row of bySeverity) counts.open[row._id] = row.count;
  for (const row of byGroup) counts.byGroup[row._id] = row.count;
  return counts;
};
