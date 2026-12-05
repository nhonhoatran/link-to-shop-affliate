import type { z } from 'zod';
import { issuesToFieldErrors, type FieldErrors } from '../validation-messages';

type Issue = z.core.$ZodIssue;

/** Messages the shared draft schema already words in Vietnamese; the generic translator would blur them. */
const SCHEMA_WORDED = /(^|\.)(slug|title|name|crop|modelCrop|sourceAnchor)$/;

/** Draft issues keyed by draft path (`title`, `collection.slug`, `items.0.crop`). */
export const draftIssuesToErrors = (issues: readonly Issue[]): FieldErrors => {
  const generic = issuesToFieldErrors(issues);
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const key = issue.path.join('.');
    if (key in errors) continue;
    errors[key] = issue.code === 'custom' && SCHEMA_WORDED.test(key) ? issue.message : (generic[key] ?? issue.message);
  }
  return errors;
};

/** The API roots field names at the request body (`draft.title`) on save and at the draft on apply. */
export const stripDraftPrefix = (fields: FieldErrors): FieldErrors =>
  Object.fromEntries(Object.entries(fields).map(([key, message]) => [key.replace(/^draft\./, ''), message]));

/** Rekeys `items.<index>.*` as `items.<id>.*` so an error stays on its item when the list is reordered or shrinks. */
export const keyItemErrorsById = (errors: FieldErrors, items: readonly { id: string }[]): FieldErrors =>
  Object.fromEntries(
    Object.entries(errors).map(([key, message]) => {
      const match = /^items\.(\d+)(\..*)?$/.exec(key);
      const id = match ? items[Number(match[1])]?.id : undefined;
      return [match && id ? `items.${id}${match[2] ?? ''}` : key, message];
    }),
  );

/** First message for a field or anything nested under it (`items.0.crop` also covers `items.0.crop.width`). */
export const groupError = (errors: FieldErrors, key: string): string | undefined => {
  const found = Object.keys(errors).find((name) => name === key || name.startsWith(`${key}.`));
  return found === undefined ? undefined : errors[found];
};

/** Ids of the items that have an error (keys made by `keyItemErrorsById`). */
export const invalidItemIds = (errors: FieldErrors): Set<string> =>
  new Set(Object.keys(errors).flatMap((key) => /^items\.([^.]+)(\.|$)/.exec(key)?.[1] ?? []));
