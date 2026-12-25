'use client';

import type { AdminOutfitDto } from '@under30ss/shared';
import { useMemo, useState } from 'react';
import { LookbookLayout } from '@/components/lookbook';
import type { EditorState } from '@/hooks/admin/editor-state';
import styles from './admin.module.css';
import editorStyles from './admin-editor.module.css';
import { AdminPanel } from './admin-panel';
import { FormError } from './field-error';
import { mapEditorStateToPublicDto } from './map-editor-state-to-public-dto';

type Width = 'desktop' | 'mobile';

export function LivePreviewPanel({ state, source }: { state: EditorState; source?: AdminOutfitDto }) {
  const hasHtml = source?.hasHtml;
  const [width, setWidth] = useState<Width>('desktop');
  const outfit = useMemo(() => mapEditorStateToPublicDto(state), [state]);
  // Items hidden on purpose never reach the lookbook and need no anchor, so only visible ones count as missing.
  const missingAnchor = state.items.filter((item) => !item.hidden).length - outfit.items.length;

  return (
    <AdminPanel
      id="editor-preview"
      title="Xem trước"
      actions={
        <div role="group" aria-label="Kích thước xem trước" className={styles.btnGroup}>
          {(['desktop', 'mobile'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={width === value}
              className={`${styles.btn} ${styles.btnSecondary} ${styles.btnToggle}`}
              onClick={() => setWidth(value)}
            >
              {value === 'desktop' ? 'Máy tính' : 'Điện thoại'}
            </button>
          ))}
        </div>
      }
    >
      <FormError
        tone="warning"
        message={!hasHtml && missingAnchor > 0 ? `${missingAnchor} món chưa đặt điểm nên chưa hiện trong bản xem trước và trên trang thật` : null}
      />
      <div className={`${editorStyles.previewFrame} ${width === 'mobile' ? editorStyles.previewMobile : ''}`}>
        <LookbookLayout outfit={hasHtml ? { ...outfit, hasHtml, htmlAspectRatio: source.htmlAspectRatio, htmlScrolls: source.htmlScrolls } : outfit} headingLevel="h2" adminPreview />
      </div>
    </AdminPanel>
  );
}
