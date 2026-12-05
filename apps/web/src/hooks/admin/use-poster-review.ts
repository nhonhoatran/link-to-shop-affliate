'use client';

import { useRef, useState } from 'react';
import {
  POSTER_IMPORT_API_PATHS,
  approvedDesktopDraftSchema,
  desktopDraftSchema,
  type ApplyPosterImportResponse,
  type DesktopDraft,
  type PosterReviewDto,
  type SavePosterDraftResponse,
} from '@under30ss/shared';
import { APPLIED_TOAST, REVIEW_FIXES_NEEDED, SAVED_TOAST, SAVE_FIXES_NEEDED } from '@/components/admin/ai-import/ai-import-copy';
import { draftIssuesToErrors, keyItemErrorsById, stripDraftPrefix } from '@/components/admin/ai-import/poster-review-errors';
import { describeApiFailure } from '@/components/admin/describe-api-failure';
import { useAdminToast } from '@/components/admin/shell/use-admin-toast';
import type { FieldErrors } from '@/components/admin/validation-messages';
import { ApiError, apiFetch } from '@/lib/api-client-browser';
import type { SaveStatus } from './use-outfit-actions';
import { useRedirectOnUnauthorized } from './use-redirect-on-unauthorized';

const json = (value: unknown): string => JSON.stringify(value);

/** Draft state of one poster: save with a revision, then create the website draft. Both steps in one click. */
export function usePosterReview(initial: PosterReviewDto) {
  const redirectToLogin = useRedirectOnUnauthorized();
  const toast = useAdminToast();
  const [review, setReview] = useState(initial);
  const [draft, setDraft] = useState<DesktopDraft>(initial.draft);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [applying, setApplying] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  // The page was edited elsewhere or a create is running: only a reload gets the current state.
  const [stale, setStale] = useState(false);
  const [sourceGone, setSourceGone] = useState(false);
  // State updates are async: the ref stops a second click or Ctrl+S that lands before "saving" has rendered.
  const inFlight = useRef(false);

  const dirty = json(draft) !== json(review.draft);

  const fail = (found: FieldErrors, text: string) => {
    setErrors(keyItemErrorsById(found, draft.items));
    setMessage(text);
    setStatus('error');
  };

  const handleError = (error: unknown) => {
    if (redirectToLogin(error)) {
      setStatus('idle');
      return;
    }
    const failure = describeApiFailure(error);
    const fields = stripDraftPrefix(failure.fields);
    if (error instanceof ApiError) {
      if (error.code === 'GONE') setSourceGone(true);
      else if (error.status === 409 && Object.keys(fields).length === 0) setStale(true);
    }
    fail(fields, failure.message);
  };

  /** Validates, then PUTs the draft with its revision. Null when the draft does not pass validation. */
  const persist = async (): Promise<PosterReviewDto | null> => {
    const parsed = desktopDraftSchema.safeParse(draft);
    if (!parsed.success) {
      fail(draftIssuesToErrors(parsed.error.issues), SAVE_FIXES_NEEDED);
      return null;
    }
    const sent = json(draft);
    const response = await apiFetch<SavePosterDraftResponse>(POSTER_IMPORT_API_PATHS.draft(review.jobId), {
      method: 'PUT',
      json: { revision: review.revision, draft: parsed.data },
    });
    setReview(response.review);
    setDraft((now) => (json(now) === sent ? response.review.draft : now));
    return response.review;
  };

  const run = async (task: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setMessage(null);
    setStale(false);
    try {
      await task();
    } catch (error) {
      handleError(error);
    } finally {
      inFlight.current = false;
      setApplying(false);
    }
  };

  const save = (): Promise<void> => {
    // A stale page keeps its reload prompt; an unchanged draft already matches the server, so it only confirms that.
    if (review.locked || stale) return Promise.resolve();
    if (!dirty) {
      setStatus('saved');
      toast.success(SAVED_TOAST);
      return Promise.resolve();
    }
    return run(async () => {
      setStatus('saving');
      if (!(await persist())) return;
      setErrors({});
      setStatus('saved');
      toast.success(SAVED_TOAST);
    });
  };

  const apply = () =>
    run(async () => {
      if (sourceGone) return;
      const approved = approvedDesktopDraftSchema.safeParse(draft);
      if (!approved.success) {
        fail(draftIssuesToErrors(approved.error.issues), REVIEW_FIXES_NEEDED);
        return;
      }
      setApplying(true);
      setStatus('saving');
      const current = dirty ? await persist() : review;
      if (!current) return;
      const result = await apiFetch<ApplyPosterImportResponse>(POSTER_IMPORT_API_PATHS.apply(review.jobId), {
        method: 'POST',
        json: { revision: current.revision },
      });
      setReview(result.review);
      setDraft(result.review.draft);
      setErrors({});
      setStatus('saved');
      toast.success(APPLIED_TOAST);
    });

  return { review, draft, setDraft, dirty, status, applying, errors, message, stale, sourceGone, save, apply };
}
