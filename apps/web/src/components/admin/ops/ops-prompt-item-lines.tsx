import { defaultPromptItemLine, type PromptItem, type PromptLineOverrides } from '@/lib/ops/image-prompts';
import adminStyles from '../admin.module.css';
import { AdminFormField } from '../admin-form-field';
import { AI_PROMPT_LINE_RESET_LABEL, AI_PROMPT_LINES_HINT, AI_PROMPT_LINES_TITLE, aiPromptLineResetName } from './ops-copy';
import styles from './ops.module.css';

interface OpsPromptItemLinesProps {
  items: readonly PromptItem[];
  lines: PromptLineOverrides;
  onChange: (itemId: string, line: string) => void;
}

/** English line per item used by every prompt; blank falls back to the SOP line shown as placeholder. */
export function OpsPromptItemLines({ items, lines, onChange }: OpsPromptItemLinesProps) {
  return (
    <div className={styles.promptGroup}>
      <h3 className={adminStyles.panelTitle}>{AI_PROMPT_LINES_TITLE}</h3>
      <p className={adminStyles.hint}>{AI_PROMPT_LINES_HINT}</p>
      {items.map((item) => {
        const label = item.variant?.trim() ? `${item.name} (${item.variant.trim()})` : item.name;
        const value = lines[item.id] ?? '';
        return (
          <div key={item.id}>
            <AdminFormField id={`ops-prompt-line-${item.id}`} label={label}>
              {(control) => (
                <input
                  {...control}
                  value={value}
                  spellCheck={false}
                  placeholder={defaultPromptItemLine(item)}
                  onChange={(event) => onChange(item.id, event.target.value)}
                />
              )}
            </AdminFormField>
            <div className={adminStyles.btnGroup}>
              <button
                type="button"
                className={`${adminStyles.btn} ${adminStyles.btnSecondary}`}
                aria-label={aiPromptLineResetName(label)}
                disabled={!value.trim()}
                onClick={() => onChange(item.id, '')}
              >
                {AI_PROMPT_LINE_RESET_LABEL}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
