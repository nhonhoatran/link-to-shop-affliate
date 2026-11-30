import type { ReactNode } from 'react';
import { AdminFormField } from '../admin-form-field';
import adminStyles from '../admin.module.css';
import { CopyTextButton } from '../copy-text-button';
import { COPY_PROMPT_LABEL, copyPromptLabel, PROMPT_FIELD_LABEL } from './ops-copy';
import styles from './ops.module.css';

interface OpsPromptBlockProps {
  /** Used for element ids; unique per block. */
  id: string;
  title: string;
  prompt: string;
  /** The inputs that fill the prompt. */
  children?: ReactNode;
}

/** One prompt: its inputs, the generated text in a read-only box, and a copy button. */
export function OpsPromptBlock({ id, title, prompt, children }: OpsPromptBlockProps) {
  return (
    <div className={styles.promptGroup}>
      <h3 className={adminStyles.panelTitle}>{title}</h3>
      {children}
      <AdminFormField id={`${id}-prompt`} label={PROMPT_FIELD_LABEL}>
        {(control) => <textarea {...control} readOnly rows={8} spellCheck={false} value={prompt} />}
      </AdminFormField>
      <CopyTextButton text={prompt} label={COPY_PROMPT_LABEL} ariaLabel={copyPromptLabel(title)} copiedMessage={`Đã sao chép ${title.toLowerCase()}`} />
    </div>
  );
}
