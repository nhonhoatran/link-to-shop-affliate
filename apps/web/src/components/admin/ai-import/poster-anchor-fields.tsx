import { percentPointSchema, percentRectSchema, sourcePointToModel, type PercentPoint, type PercentRect } from '@under30ss/shared';
import styles from '../admin.module.css';
import formStyles from '../admin-form.module.css';
import { AdminFormField } from '../admin-form-field';
import { FieldError } from '../field-error';
import {
  ANCHOR_AT_CENTER,
  ANCHOR_CLEAR,
  ANCHOR_HINT,
  ANCHOR_LABEL,
  ANCHOR_OUTSIDE,
  ANCHOR_X,
  ANCHOR_Y,
  anchorOnModel,
} from './ai-import-copy';
import productStyles from '../products/products.module.css';

interface PosterAnchorFieldsProps {
  id: string;
  value: PercentPoint | null;
  modelCrop: PercentRect | null;
  error?: string | undefined;
  onChange: (value: PercentPoint | null) => void;
}

/** Anchor in poster percent; the line below shows where it lands on the cropped model image. */
export function PosterAnchorFields({ id, value, modelCrop, error, onChange }: PosterAnchorFieldsProps) {
  const crop = percentRectSchema.safeParse(modelCrop);
  const point = percentPointSchema.safeParse(value);
  const mapped = crop.success && point.success ? sourcePointToModel(point.data, crop.data) : null;
  const message = error ?? (value && !mapped ? ANCHOR_OUTSIDE : undefined);
  const errorId = `${id}-error`;
  const secondary = `${styles.btn} ${styles.btnSecondary}`;
  const center = crop.success ? { x: crop.data.x + crop.data.width / 2, y: crop.data.y + crop.data.height / 2 } : { x: 50, y: 50 };
  return (
    <fieldset className={formStyles.plainGroup}>
      <legend className={formStyles.label}>{ANCHOR_LABEL}</legend>
      <p className={styles.hint}>{ANCHOR_HINT}</p>
      {value ? (
        <>
          <div className={productStyles.fieldRow}>
            {([['x', ANCHOR_X], ['y', ANCHOR_Y]] as const).map(([key, label]) => (
              <AdminFormField key={key} id={`${id}-${key}`} label={label}>
                {(control) => (
                  <input
                    {...control}
                    aria-invalid={message ? true : undefined}
                    aria-describedby={message ? errorId : undefined}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step="any"
                    value={value[key]}
                    onChange={(event) => onChange({ ...value, [key]: Number(event.target.value) })}
                  />
                )}
              </AdminFormField>
            ))}
          </div>
          {mapped ? <p className={styles.hint}>{anchorOnModel(mapped.x, mapped.y)}</p> : null}
          <FieldError id={errorId} message={message} />
          <div className={styles.btnGroup}>
            <button type="button" className={secondary} onClick={() => onChange(null)}>
              {ANCHOR_CLEAR}
            </button>
          </div>
        </>
      ) : (
        <div className={styles.btnGroup}>
          <button type="button" className={secondary} onClick={() => onChange(center)}>
            {ANCHOR_AT_CENTER}
          </button>
        </div>
      )}
    </fieldset>
  );
}
