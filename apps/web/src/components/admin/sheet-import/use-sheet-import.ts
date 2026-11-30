'use client';

import { useCallback, useState } from 'react';
import {
  GOOGLE_SHEET_SYNC_PATHS,
  googleMappingSyncRequestSchema,
  googleProductSyncRequestSchema,
  SHEET_IMPORT_MAX_CHARS,
  SHEET_IMPORT_PATHS,
  mappingSheetImportRequestSchema,
  parseOutfitNumber,
  productSheetImportRequestSchema,
  type SheetImportResult,
} from '@under30ss/shared';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { apiFetch } from '@/lib/api-client-browser';
import { describeApiFailure } from '../describe-api-failure';
import { useAdminToast } from '../shell/use-admin-toast';
import { issuesToFieldErrors, type FieldErrors } from '../validation-messages';
import {
  IMPORT_APPLIED_TOAST,
  IMPORT_APPLY_BLOCKED,
  IMPORT_EMPTY_TEXT,
  IMPORT_FILE_UNREADABLE,
  IMPORT_TOO_LONG,
} from '../products/product-copy';

export type SheetImportKind = 'products' | 'mapping';
type Step = 'preview' | 'apply';
/** Where the rows come from: the pasted text or a direct read of the Google Sheet. */
export type SheetImportSource = 'text' | 'google';

const PATHS = {
  products: { preview: SHEET_IMPORT_PATHS.productsPreview, apply: SHEET_IMPORT_PATHS.productsApply },
  mapping: { preview: SHEET_IMPORT_PATHS.mappingPreview, apply: SHEET_IMPORT_PATHS.mappingApply },
} as const;

const GOOGLE_PATHS = {
  products: { preview: GOOGLE_SHEET_SYNC_PATHS.productsPreview, apply: GOOGLE_SHEET_SYNC_PATHS.productsApply },
  mapping: { preview: GOOGLE_SHEET_SYNC_PATHS.mappingPreview, apply: GOOGLE_SHEET_SYNC_PATHS.mappingApply },
} as const;

export interface SheetImportInput {
  kind: SheetImportKind;
  outfitNumber: string;
  text: string;
}

/** Identity of what a preview was computed from: apply is only allowed while it still matches the form. */
const inputKey = ({ kind, outfitNumber, text }: SheetImportInput, source: SheetImportSource): string => {
  const number = kind === 'mapping' ? outfitNumber.trim() : '';
  return source === 'google' ? `google\n${kind}\n${number}` : `${kind}\n${number}\n${text}`;
};

const buildRequest = ({ kind, outfitNumber, text }: SheetImportInput, source: SheetImportSource) => {
  const number = parseOutfitNumber(outfitNumber.trim()) ?? -1;
  if (source === 'google') return kind === 'mapping' ? { outfitNumber: number } : {};
  return kind === 'mapping' ? { text, outfitNumber: number } : { text };
};

const requestSchema = (kind: SheetImportKind, source: SheetImportSource) => {
  if (source === 'google') return kind === 'mapping' ? googleMappingSyncRequestSchema : googleProductSyncRequestSchema;
  return kind === 'mapping' ? mappingSheetImportRequestSchema : productSheetImportRequestSchema;
};

export const applyBlockedReason = (
  result: SheetImportResult | null,
  previewedKey: string | null,
  currentKey: string,
): string | null => {
  if (!result || previewedKey === null) return IMPORT_APPLY_BLOCKED.notPreviewed;
  if (result.applied) return IMPORT_APPLY_BLOCKED.applied;
  if (previewedKey !== currentKey) return IMPORT_APPLY_BLOCKED.stale;
  if (result.missingRequired.length > 0) return IMPORT_APPLY_BLOCKED.missingColumns;
  if (result.summary.create + result.summary.update === 0) return IMPORT_APPLY_BLOCKED.nothingToApply;
  return null;
};

/** State and requests of the sheet import page. Pasted text lives in memory only. */
export function useSheetImport(input: SheetImportInput) {
  const toast = useAdminToast();
  const redirectToLogin = useRedirectOnUnauthorized();
  const [result, setResult] = useState<SheetImportResult | null>(null);
  const [previewedKey, setPreviewedKey] = useState<string | null>(null);
  const [pending, setPending] = useState<Step | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  // Source of the last successful preview; "Áp dụng" goes to the same source.
  const [source, setSource] = useState<SheetImportSource>('text');
  const [pendingSource, setPendingSource] = useState<SheetImportSource>('text');

  const currentKey = inputKey(input, source);
  const blockedReason = applyBlockedReason(result, previewedKey, currentKey);

  const run = useCallback(
    async (step: Step, from: SheetImportSource) => {
      setFormError(null);
      setFieldErrors({});
      if (from === 'text' && input.text.trim() === '') return setFieldErrors({ text: IMPORT_EMPTY_TEXT });
      if (from === 'text' && input.text.length > SHEET_IMPORT_MAX_CHARS) return setFieldErrors({ text: IMPORT_TOO_LONG });
      const parsed = requestSchema(input.kind, from).safeParse(buildRequest(input, from));
      if (!parsed.success) return setFieldErrors(issuesToFieldErrors(parsed.error.issues));

      const key = inputKey(input, from);
      const path = (from === 'google' ? GOOGLE_PATHS : PATHS)[input.kind][step];
      setPending(step);
      setPendingSource(from);
      try {
        const next = await apiFetch<SheetImportResult>(path, { method: 'POST', json: parsed.data });
        setResult(next);
        setPreviewedKey(key);
        setSource(from);
        // A refused apply (applied: false) is reported inline by the result panel; the toast is for success only.
        if (step === 'apply' && next.applied) toast.success(IMPORT_APPLIED_TOAST);
      } catch (error) {
        if (redirectToLogin(error)) return;
        const failure = describeApiFailure(error);
        setFieldErrors(failure.fields);
        setFormError(failure.message);
      } finally {
        setPending(null);
      }
    },
    [input, redirectToLogin, toast],
  );

  /** Reads a CSV/TSV file into text; returns null (and sets the error) when it cannot be used. */
  const readFile = useCallback(async (file: File): Promise<string | null> => {
    setFormError(null);
    setFieldErrors({});
    try {
      const text = await file.text();
      if (text.length > SHEET_IMPORT_MAX_CHARS) {
        setFieldErrors({ file: IMPORT_TOO_LONG });
        return null;
      }
      return text;
    } catch {
      setFieldErrors({ file: IMPORT_FILE_UNREADABLE });
      return null;
    }
  }, []);

  return {
    result,
    pending,
    formError,
    fieldErrors,
    blockedReason,
    source,
    pendingSource,
    preview: () => run('preview', 'text'),
    previewGoogle: () => run('preview', 'google'),
    apply: () => run('apply', source),
    readFile,
  };
}
