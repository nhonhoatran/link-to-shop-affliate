import type { LinkCheckResult, OpsContent, OpsStage, OpsSteps, OutfitOpsDto } from '@under30ss/shared';
import { addDaysToIsoDate } from '../lib/calendar-date';
import type { LinkCheckDoc, OutfitOpsDoc } from '../models/outfit-model';

export const toOpsSteps = (steps: OutfitOpsDoc['steps'] | undefined): OpsSteps =>
  Object.fromEntries(
    Object.entries(steps ?? {})
      .filter(([, state]) => Boolean(state))
      .map(([key, state]) => [key, { doneAt: new Date(state.doneAt).toISOString(), by: state.by }]),
  ) as OpsSteps;

const toOpsContent = (content: OutfitOpsDoc['content'] | undefined): OpsContent =>
  Object.fromEntries(Object.entries(content ?? {}).filter(([, value]) => typeof value === 'string' && value !== '')) as OpsContent;

const compact = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined && entry !== null)) as T;

export const toLinkCheck = (doc: LinkCheckDoc | undefined): LinkCheckResult | undefined =>
  doc && {
    checkedAt: new Date(doc.checkedAt).toISOString(),
    page: compact(doc.page),
    items: (doc.items ?? []).map((item) => compact(item)),
  };

/** A missing `ops` subdocument means nothing has been checked or written yet. */
export const toOpsDto = (ops: OutfitOpsDoc | undefined, reviewAfterDays: number): OutfitOpsDto => {
  const stage: OpsStage = ops?.stage ?? 'new';
  const content = toOpsContent(ops?.content);
  const linkCheck = toLinkCheck(ops?.linkCheck);
  return {
    stage,
    steps: toOpsSteps(ops?.steps),
    content,
    ...(stage === 'posted' && content.postedAt ? { metricsDueOn: addDaysToIsoDate(content.postedAt, reviewAfterDays) } : {}),
    ...(linkCheck ? { linkCheck } : {}),
  };
};
