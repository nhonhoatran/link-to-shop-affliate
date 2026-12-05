import type { AlertSeverity, AlertType } from '@under30ss/shared';
import type { LinkHealthKind } from '../../models/link-health-model';
import { reconcileAlerts, type AlertCandidate } from '../alerts/ops-alert-service';
import { isDead, type HealthState } from './link-health-state';
import type { HealthTarget } from './link-health-targets';

export const LINKS_ALERT_SCOPE = 'daily:links';

interface Wording {
  type: AlertType;
  message: string;
  hint: string;
}

const WORDING: Record<LinkHealthKind, Wording> = {
  affiliate: { type: 'link-affiliate-dead', message: 'Link affiliate không còn mở được', hint: 'Mở link bằng tay; nếu shop đã gỡ sản phẩm thì thay link trong Sheet' },
  'product-image': { type: 'link-product-image-dead', message: 'Ảnh sản phẩm ở nguồn không còn tải được (web vẫn còn ảnh đã lưu)', hint: 'Không cần làm gì gấp; cập nhật ảnh trong Sheet khi tiện' },
  'model-image': { type: 'link-source-image-dead', message: 'Ảnh mẫu trong Sheet không còn tải được — lần đổi ảnh sau sẽ lỗi', hint: 'Kiểm tra quyền chia sẻ của file ảnh hoặc dán lại link ảnh' },
};

const severityOf = (kind: LinkHealthKind, inPublished: boolean): AlertSeverity => {
  if (kind === 'affiliate') return inPublished ? 'critical' : 'warning';
  return kind === 'model-image' ? 'warning' : 'info';
};

export const buildLinkCandidates = (targets: readonly HealthTarget[], states: ReadonlyMap<string, HealthState>, deadAfterFailedDays: number): AlertCandidate[] =>
  targets.flatMap((target) => {
    const state = states.get(target.id);
    if (!isDead(state, deadAfterFailedDays)) return [];
    const wording = WORDING[target.kind];
    // The URL stays out of the alert: Drive links can carry private ids, and the subject already names the owner.
    return target.subjects.map((subject) => ({
      type: wording.type,
      severity: severityOf(target.kind, subject.inPublished),
      subject: { kind: subject.kind, key: subject.key, label: subject.label },
      message: `${wording.message} (lỗi ${state!.consecutiveFailedDays} ngày liên tiếp)`,
      hint: wording.hint,
      details: { ...(state!.lastHttpStatus !== undefined ? { httpStatus: state!.lastHttpStatus } : {}), failedDays: state!.consecutiveFailedDays, lastCheckedAt: state!.lastCheckedAt.toISOString() },
    }));
  });

export const reconcileLinkAlerts = async (targets: readonly HealthTarget[], states: ReadonlyMap<string, HealthState>, deadAfterFailedDays: number, now: Date): Promise<number> => {
  const candidates = buildLinkCandidates(targets, states, deadAfterFailedDays);
  await reconcileAlerts(LINKS_ALERT_SCOPE, candidates, now);
  return candidates.length;
};
