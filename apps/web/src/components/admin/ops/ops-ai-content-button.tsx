'use client';

import type { AiJobDto, AiStatusDto } from '@under30ss/shared';
import { hasContentToReplace, toAiContentDraft, type AiContentDraft } from '@/lib/ops/apply-ai-content';
import { OpsAiDraftControl, type AiDraftPlan } from './ops-ai-draft-control';
import {
  AI_CONTENT_APPLIED_MESSAGE,
  AI_CONTENT_CONFIRM,
  AI_CONTENT_FIELD_NAMES,
  AI_CONTENT_LABEL,
  AI_CONTENT_NO_LINK,
  aiContentTooLongNote,
  aiReviewNote,
} from './ops-copy';

interface OpsAiContentButtonProps {
  outfitId: string;
  number?: number | undefined;
  siteUrl: string;
  aiStatus: AiStatusDto | null;
  /** Current form values; decides whether applying the draft needs a confirmation. */
  current: AiContentDraft;
  onApply: (draft: Partial<AiContentDraft>) => void;
}

/** Fills caption, hashtags and pinned comment in the form without saving; asks before replacing text. */
export function OpsAiContentButton({ outfitId, number, siteUrl, aiStatus, current, onApply }: OpsAiContentButtonProps) {
  const plan = (job: AiJobDto): AiDraftPlan | null => {
    const converted = toAiContentDraft(job.result, { siteUrl, number });
    if (!converted) return null;
    return {
      notes: [
        ...job.warnings,
        ...(converted.missingLink ? [AI_CONTENT_NO_LINK] : []),
        ...converted.overLimit.map(({ field, max }) => aiContentTooLongNote(AI_CONTENT_FIELD_NAMES[field], max)),
        ...converted.reviewReasons.map(aiReviewNote),
      ],
      replacesText: hasContentToReplace(current),
      apply: () => onApply(converted.draft),
    };
  };

  return (
    <OpsAiDraftControl
      feature="content"
      label={AI_CONTENT_LABEL}
      outfitId={outfitId}
      aiStatus={aiStatus}
      appliedMessage={AI_CONTENT_APPLIED_MESSAGE}
      confirm={AI_CONTENT_CONFIRM}
      plan={plan}
      inForm
    />
  );
}
