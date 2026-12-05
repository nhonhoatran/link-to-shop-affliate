'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { newDraftItem, normalizeOrders, type PosterImportDetailDto } from '@under30ss/shared';
import { useElementHeightVar } from '@/hooks/admin/use-element-height-var';
import { usePosterReview } from '@/hooks/admin/use-poster-review';
import { useSaveShortcut } from '@/hooks/admin/use-save-shortcut';
import { useUnsavedChangesGuard } from '@/hooks/admin/use-unsaved-changes-guard';
import { useWideEditorLayout } from '@/hooks/admin/use-wide-editor-layout';
import styles from '../admin.module.css';
import editorStyles from '../admin-editor.module.css';
import { ConfirmDialog } from '../confirm-dialog';
import { EditorTabs, type EditorTabPanel } from '../editor-tabs';
import { FormError } from '../field-error';
import { firstTabWithError, mapErrorsToEditorTabs, type EditorTabId } from '../map-errors-to-editor-tabs';
import { LEAVE_MESSAGE, LEAVE_TITLE, REVISION_STALE_RELOAD, TABS_LABEL, TAB_LABELS } from './ai-import-copy';
import type { PosterSource } from './poster-crop-preview';
import { invalidItemIds } from './poster-review-errors';
import { PosterInfoPane, PosterItemsPane, PosterPreviewPane } from './poster-review-panes';
import { PosterReviewToolbar } from './poster-review-toolbar';

/** Review page of one analysed poster: edit the draft, then create the website draft in one click. */
export function PosterReviewEditor({ detail, filename }: { detail: PosterImportDetailDto; filename: string }) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelsRef = useRef<HTMLDivElement>(null);
  useElementHeightVar(rootRef, '[data-editor-actions]', '--editor-actions-height');
  const state = usePosterReview(detail.review!);
  const { review, draft, setDraft, errors } = state;
  const guard = useUnsavedChangesGuard(state.dirty && !review.locked, (href) => router.push(href));
  useSaveShortcut(() => void state.save());
  const wide = useWideEditorLayout();

  const [selectedId, setSelectedId] = useState<string | null>(draft.items[0]?.id ?? null);
  const [activeTab, setActiveTab] = useState<EditorTabId>('info');
  const [focusRequest, setFocusRequest] = useState(0);

  const editable = !review.locked;
  const inputsOff = !editable || state.applying;
  const done = review.locked && review.receipt?.status === 'complete';
  const source: PosterSource | null = detail.source
    ? { url: detail.source.contentPath, width: detail.source.width, height: detail.source.height }
    : null;
  const sourceMissing = source === null || state.sourceGone;
  const selected = draft.items.find((item) => item.id === selectedId);
  const errorTabs = useMemo(() => mapErrorsToEditorTabs(errors), [errors]);

  useEffect(() => {
    const target = firstTabWithError(errorTabs);
    if (!target) return;
    const invalid = invalidItemIds(errors);
    const firstInvalid = draft.items.find((item) => invalid.has(item.id));
    if (firstInvalid) setSelectedId(firstInvalid.id);
    setActiveTab(target);
    setFocusRequest((count) => count + 1);
    // Only a new error set should move focus, not every keystroke afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors]);

  // Runs after the tab switch and item selection have rendered, so the invalid field is visible.
  useEffect(() => {
    if (focusRequest === 0) return;
    panelsRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [focusRequest]);

  const addItem = () => {
    const item = newDraftItem(draft.items);
    setDraft({ ...draft, items: [...draft.items, item] });
    setSelectedId(item.id);
  };
  const removeSelected = () => {
    const items = normalizeOrders(draft.items.filter((item) => item.id !== selectedId));
    setDraft({ ...draft, items });
    setSelectedId(items[0]?.id ?? null);
  };

  const panels: EditorTabPanel<EditorTabId>[] = [
    {
      id: 'info',
      label: TAB_LABELS.info,
      className: editorStyles.paneInfo,
      content: <PosterInfoPane draft={draft} errors={errors} disabled={inputsOff} onChange={setDraft} />,
    },
    {
      id: 'items',
      label: TAB_LABELS.items,
      className: editorStyles.paneItems,
      content: (
        <PosterItemsPane
          draft={draft}
          errors={errors}
          disabled={inputsOff}
          selected={selected}
          source={source}
          onChange={setDraft}
          onSelect={setSelectedId}
          onAdd={addItem}
          onRemove={removeSelected}
        />
      ),
    },
    {
      id: 'preview',
      label: TAB_LABELS.preview,
      className: editorStyles.panePreview,
      content: <PosterPreviewPane draft={draft} source={source} selectedId={selectedId} editable={editable} done={done} onChange={setDraft} />,
    },
  ];

  return (
    <div ref={rootRef} className={editorStyles.root}>
      <PosterReviewToolbar
        filename={filename}
        review={review}
        dirty={state.dirty && editable}
        status={state.status}
        applying={state.applying}
        sourceMissing={sourceMissing}
        onSave={() => void state.save()}
        onApply={() => void state.apply()}
      />
      <FormError message={state.message} />
      {state.stale ? (
        <div className={styles.btnGroup}>
          <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => window.location.reload()}>
            {REVISION_STALE_RELOAD}
          </button>
        </div>
      ) : null}
      <div ref={panelsRef}>
        <EditorTabs
          label={TABS_LABEL}
          panels={panels}
          active={activeTab}
          onActiveChange={setActiveTab}
          errorTabs={errorTabs}
          wide={wide}
          panelsClassName={editorStyles.panels}
        />
      </div>
      <ConfirmDialog
        open={guard.pendingHref !== null}
        title={LEAVE_TITLE}
        message={LEAVE_MESSAGE}
        confirmLabel="Rời trang"
        cancelLabel="Ở lại"
        danger
        onCancel={guard.cancelLeave}
        onConfirm={guard.confirmLeave}
      />
    </div>
  );
}
