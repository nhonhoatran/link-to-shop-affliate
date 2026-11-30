import {
  applyOpsStepChange,
  checkOpsContentChange,
  computeOpsStage,
  OPS_GATE_MESSAGES,
  type LinkCheckResult,
  type OpsContent,
  type OpsStepKey,
  type OpsSteps,
  type OutfitOpsDto,
  type OutfitStatus,
} from '@under30ss/shared';
import type { Env } from '../config/env-config';
import { conflict } from '../lib/app-error';
import { isObjectId } from '../lib/object-id';
import { OutfitModel, type OutfitOpsDoc } from '../models/outfit-model';
import { toOpsDto, toOpsSteps } from './outfit-ops-mapper';

const CONCURRENT_MESSAGE = 'Tiến độ vừa được cập nhật ở nơi khác, vui lòng tải lại và thử lại';
const MAX_ATTEMPTS = 2;

interface OpsSnapshot {
  status: OutfitStatus;
  ops?: OutfitOpsDoc;
}

type OpsChange = { steps: OpsSteps; content: OpsContent; linkCheck?: LinkCheckResult } | { failure: string; field: string };

const readSnapshot = (id: string): Promise<OpsSnapshot | null> =>
  OutfitModel.findById(id).select({ status: 1, ops: 1 }).lean<OpsSnapshot>();

export const getOutfitOps = async (id: string, env: Env): Promise<OutfitOpsDto | null> => {
  if (!isObjectId(id)) return null;
  const snapshot = await readSnapshot(id);
  return snapshot ? toOpsDto(snapshot.ops, env.OPS_METRICS_REVIEW_AFTER_DAYS) : null;
};

/**
 * Read-modify-write guarded by `ops.revision`; `timestamps: false` keeps the outfit's updatedAt (feed order).
 * A lost race re-reads once, then reports a conflict.
 */
const mutateOps = async (
  id: string,
  env: Env,
  change: (snapshot: { status: OutfitStatus; steps: OpsSteps; content: OpsContent }) => OpsChange,
): Promise<OutfitOpsDto | null> => {
  if (!isObjectId(id)) return null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const snapshot = await readSnapshot(id);
    if (!snapshot) return null;
    const result = change({
      status: snapshot.status,
      steps: toOpsSteps(snapshot.ops?.steps),
      content: toOpsDtoContent(snapshot.ops, env),
    });
    if ('failure' in result) throw conflict(result.failure, { [result.field]: result.failure });
    const revision = (snapshot.ops?.revision ?? 0) + 1;
    const ops: OutfitOpsDoc = {
      stage: computeOpsStage(result.steps),
      steps: Object.fromEntries(
        Object.entries(result.steps).map(([key, state]) => [key, { doneAt: new Date(state.doneAt), by: state.by }]),
      ),
      content: result.content,
      revision,
    };
    // Other ops writes keep the last destination check; a new run replaces it.
    const linkCheck = result.linkCheck
      ? { ...result.linkCheck, checkedAt: new Date(result.linkCheck.checkedAt) }
      : snapshot.ops?.linkCheck;
    if (linkCheck) ops.linkCheck = linkCheck;
    const guard = snapshot.ops ? { 'ops.revision': snapshot.ops.revision } : { ops: { $exists: false } };
    const updated = await OutfitModel.findOneAndUpdate(
      { _id: id, ...guard },
      { $set: { ops } },
      { returnDocument: 'after', timestamps: false },
    ).lean<OpsSnapshot>();
    if (updated) return toOpsDto(updated.ops, env.OPS_METRICS_REVIEW_AFTER_DAYS);
  }
  throw conflict(CONCURRENT_MESSAGE);
};

const toOpsDtoContent = (ops: OutfitOpsDoc | undefined, env: Env): OpsContent =>
  toOpsDto(ops, env.OPS_METRICS_REVIEW_AFTER_DAYS).content;

export const setOutfitOpsStep = (
  id: string,
  step: OpsStepKey,
  done: boolean,
  adminEmail: string,
  env: Env,
  now: Date = new Date(),
): Promise<OutfitOpsDto | null> =>
  mutateOps(id, env, ({ status, steps, content }) => {
    const result = applyOpsStepChange(steps, step, done, { status, content }, { doneAt: now.toISOString(), by: adminEmail });
    return result.ok
      ? { steps: result.steps, content }
      : { failure: OPS_GATE_MESSAGES[result.reason], field: 'step' };
  });

/** Stores the last destination check; steps and content are untouched and no milestone is ticked. */
export const storeOutfitLinkCheck = (id: string, linkCheck: LinkCheckResult, env: Env): Promise<OutfitOpsDto | null> =>
  mutateOps(id, env, ({ steps, content }) => ({ steps, content, linkCheck }));

/** Empty strings are dropped so the stored bundle only holds what the admin filled in. */
const compactContent = (content: OpsContent): OpsContent =>
  Object.fromEntries(Object.entries(content).filter(([, value]) => value !== undefined && value !== '')) as OpsContent;

export const replaceOutfitOpsContent = (id: string, content: OpsContent, env: Env): Promise<OutfitOpsDto | null> => {
  const next = compactContent(content);
  return mutateOps(id, env, ({ steps }) => {
    const reason = checkOpsContentChange(steps, next);
    return reason ? { failure: OPS_GATE_MESSAGES[reason], field: 'content' } : { steps, content: next };
  });
};
