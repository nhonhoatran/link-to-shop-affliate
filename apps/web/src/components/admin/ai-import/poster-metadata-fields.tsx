'use client';

import { useState } from 'react';
import { slugifyVietnamese, type DesktopDraft } from '@under30ss/shared';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import type { FieldErrors } from '../validation-messages';
import { COVER_HINT, FIELD, PANEL_COLLECTION, PANEL_INFO, slugHint } from './ai-import-copy';

interface PosterMetadataFieldsProps {
  draft: DesktopDraft;
  errors: FieldErrors;
  onChange: (draft: DesktopDraft) => void;
}

export function PosterMetadataFields({ draft, errors, onChange }: PosterMetadataFieldsProps) {
  // A slug the AI wrote from another source than the name counts as edited: typing the name must not overwrite it.
  const [slugEdited, setSlugEdited] = useState(draft.slug !== slugifyVietnamese(draft.title));
  const [collectionSlugEdited, setCollectionSlugEdited] = useState(draft.collection.slug !== slugifyVietnamese(draft.collection.name));
  const setCollection = (patch: Partial<DesktopDraft['collection']>) => onChange({ ...draft, collection: { ...draft.collection, ...patch } });
  return (
    <>
      <AdminPanel id="poster-info" title={PANEL_INFO}>
        <AdminFormField id="poster-title" label={FIELD.title} error={errors.title}>
          {(control) => (
            <input
              {...control}
              value={draft.title}
              maxLength={120}
              onChange={(e) => {
                const title = e.target.value;
                onChange(slugEdited ? { ...draft, title } : { ...draft, title, slug: slugifyVietnamese(title) });
              }}
            />
          )}
        </AdminFormField>
        <AdminFormField id="poster-slug" label={FIELD.slug} hint={slugHint(!slugEdited)} error={errors.slug}>
          {(control) => (
            <input
              {...control}
              value={draft.slug}
              maxLength={80}
              onChange={(e) => {
                setSlugEdited(true);
                onChange({ ...draft, slug: e.target.value });
              }}
            />
          )}
        </AdminFormField>
        <AdminFormField id="poster-seo" label={FIELD.seo} error={errors.seoDescription}>
          {(control) => (
            <textarea {...control} rows={3} value={draft.seoDescription} maxLength={300} onChange={(e) => onChange({ ...draft, seoDescription: e.target.value })} />
          )}
        </AdminFormField>
      </AdminPanel>
      <AdminPanel id="poster-collection" title={PANEL_COLLECTION}>
        <AdminFormField id="poster-collection-name" label={FIELD.collectionName} error={errors['collection.name']}>
          {(control) => (
            <input
              {...control}
              value={draft.collection.name}
              maxLength={80}
              onChange={(e) => {
                const name = e.target.value;
                setCollection(collectionSlugEdited ? { name } : { name, slug: slugifyVietnamese(name) });
              }}
            />
          )}
        </AdminFormField>
        <AdminFormField id="poster-collection-slug" label={FIELD.collectionSlug} hint={slugHint(!collectionSlugEdited)} error={errors['collection.slug']}>
          {(control) => (
            <input
              {...control}
              value={draft.collection.slug}
              maxLength={80}
              onChange={(e) => {
                setCollectionSlugEdited(true);
                setCollection({ slug: e.target.value });
              }}
            />
          )}
        </AdminFormField>
        <AdminFormField id="poster-collection-description" label={FIELD.collectionDescription} hint={COVER_HINT} error={errors['collection.description']}>
          {(control) => (
            <textarea {...control} rows={3} value={draft.collection.description} maxLength={500} onChange={(e) => setCollection({ description: e.target.value })} />
          )}
        </AdminFormField>
      </AdminPanel>
    </>
  );
}
