import { percentRectSchema, type PercentRect } from '@under30ss/shared';
import styles from '../admin.module.css';
import formStyles from '../admin-form.module.css';
import { AdminFormField } from '../admin-form-field';
import { FieldError } from '../field-error';
import { CROP_CLEAR, CROP_EMPTY, CROP_FULL, CROP_INVALID, CROP_LABELS } from './ai-import-copy';
import productStyles from '../products/products.module.css';

interface PosterCropFieldsProps {
  /** Unique per crop on the page, e.g. `model-crop` or `item-crop`. */
  id: string;
  label: string;
  value: PercentRect | null;
  /** Message from a save or create attempt (e.g. a missing crop). */
  error?: string | undefined;
  /** The panel title already says it: keep the legend for screen readers only. */
  hideLegend?: boolean;
  onChange: (value: PercentRect | null) => void;
}

const KEYS = ['x', 'y', 'width', 'height'] as const;

/** Percent rectangle on the poster; the four inputs share one error shown once under the group. */
export function PosterCropFields({ id, label, value, error, hideLegend = false, onChange }: PosterCropFieldsProps) {
  const rangeInvalid = value !== null && !percentRectSchema.safeParse(value).success;
  const message = error ?? (rangeInvalid ? CROP_INVALID : undefined);
  const errorId = `${id}-error`;
  const secondary = `${styles.btn} ${styles.btnSecondary}`;
  return (
    <fieldset className={formStyles.plainGroup}>
      <legend className={hideLegend ? styles.srOnly : formStyles.label}>{label}</legend>
      {value ? (
        <div className={productStyles.fieldRow}>
          {KEYS.map((key) => (
            <AdminFormField key={key} id={`${id}-${key}`} label={CROP_LABELS[key]}>
              {(control) => (
                <input
                  {...control}
                  aria-invalid={message ? true : undefined}
                  aria-describedby={message ? errorId : undefined}
                  type="number"
                  inputMode="decimal"
                  min={key === 'width' || key === 'height' ? 0.01 : 0}
                  max={100}
                  step="any"
                  value={value[key]}
                  onChange={(event) => onChange({ ...value, [key]: Number(event.target.value) })}
                />
              )}
            </AdminFormField>
          ))}
        </div>
      ) : (
        <p className={styles.hint}>{CROP_EMPTY}</p>
      )}
      <FieldError id={errorId} message={message} />
      <div className={styles.btnGroup}>
        <button
          type="button"
          className={secondary}
          aria-invalid={!value && message ? true : undefined}
          aria-describedby={!value && message ? errorId : undefined}
          onClick={() => onChange({ x: 0, y: 0, width: 100, height: 100 })}
        >
          {CROP_FULL}
        </button>
        {value ? (
          <button type="button" className={secondary} onClick={() => onChange(null)}>
            {CROP_CLEAR}
          </button>
        ) : null}
      </div>
    </fieldset>
  );
}
