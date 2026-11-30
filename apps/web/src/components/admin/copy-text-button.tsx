'use client';

import { useState } from 'react';
import styles from './admin.module.css';
import { StatusMessage } from './save-status-text';

export const CLIPBOARD_FAILED_MESSAGE = 'Không truy cập được clipboard. Chọn nội dung và sao chép thủ công.';

interface CopyTextButtonProps {
  text: string;
  /** Button label, e.g. "Sao chép link". */
  label?: string;
  /** Accessible name when the visible label repeats on one page, e.g. "Sao chép prompt: Prompt 1". */
  ariaLabel?: string;
  /** Status line after a successful copy. */
  copiedMessage?: string;
}

/**
 * Secondary button that copies `text`, with the polite status line under it (same live region and
 * wording as the desktop token form). The result only shows while the text is still the copied one.
 */
export function CopyTextButton({ text, label = 'Sao chép', ariaLabel, copiedMessage = 'Đã sao chép' }: CopyTextButtonProps) {
  const [result, setResult] = useState<{ text: string; message: string } | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setResult({ text, message: copiedMessage });
    } catch {
      setResult({ text, message: CLIPBOARD_FAILED_MESSAGE });
    }
  };

  return (
    <div>
      <button
        type="button"
        className={`${styles.btn} ${styles.btnSecondary}`}
        disabled={text.length === 0}
        aria-label={ariaLabel}
        onClick={() => void copy()}
      >
        {label}
      </button>
      <StatusMessage>{result && result.text === text ? result.message : ''}</StatusMessage>
    </div>
  );
}
