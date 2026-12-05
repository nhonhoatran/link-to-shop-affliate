import { AI_LINK_TOKEN, aiContentOutputSchema, opsContentSchema } from '@under30ss/shared';
import { outfitShortUrl, type OpsContentValues } from './ops-notices';

const DRAFT_FIELDS = ['caption', 'hashtags', 'pinnedComment'] as const;
type DraftField = (typeof DRAFT_FIELDS)[number];
export type AiContentDraft = Pick<OpsContentValues, DraftField>;

export interface AiContentDraftResult {
  /** Only the fields the AI actually wrote; an empty answer never blanks a field. */
  draft: Partial<AiContentDraft>;
  reviewReasons: string[];
  /** The outfit has no number, so the {{link}} token was dropped instead of replaced. */
  missingLink: boolean;
  /** Fields longer than the save limit once the link is in, with that limit. */
  overLimit: { field: DraftField; max: number }[];
}

const dropToken = (text: string): string =>
  text
    .split(AI_LINK_TOKEN)
    .join('')
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd())
    .join('\n')
    .trim();

/** Turns a finished content job's result into form values; null when the stored result is not a content draft. */
export const toAiContentDraft = (result: unknown, options: { siteUrl: string; number: number | undefined }): AiContentDraftResult | null => {
  const parsed = aiContentOutputSchema.safeParse(result);
  if (!parsed.success) return null;
  const link = outfitShortUrl(options.siteUrl, options.number);
  const draft: Partial<AiContentDraft> = {};
  for (const field of DRAFT_FIELDS) {
    const text = parsed.data[field];
    const filled = link ? text.split(AI_LINK_TOKEN).join(link) : dropToken(text);
    if (filled.trim()) draft[field] = filled;
  }
  return {
    draft,
    reviewReasons: parsed.data.reviewReasons,
    missingLink: !link,
    overLimit: DRAFT_FIELDS.flatMap((field) => {
      const max = opsContentSchema.shape[field].unwrap().maxLength;
      return max !== null && (draft[field]?.length ?? 0) > max ? [{ field, max }] : [];
    }),
  };
};

/** True when any of the three fields the draft replaces already has text. */
export const hasContentToReplace = (values: AiContentDraft): boolean => DRAFT_FIELDS.some((field) => values[field].trim() !== '');
