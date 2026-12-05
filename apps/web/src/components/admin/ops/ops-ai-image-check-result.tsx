import { IMAGE_CHECK_ITEMS, type AiImageCheckOutput } from '@under30ss/shared';
import adminStyles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { FormError, StatusTag } from '../field-error';
import {
  AI_IMAGE_CHECK_CAPTION,
  AI_IMAGE_CHECK_COLUMNS,
  AI_IMAGE_CHECK_ITEM_GONE,
  AI_IMAGE_CHECK_VERDICT_LABELS,
  AI_IMAGE_CHECK_WHOLE_OUTFIT,
} from './ops-copy';
import styles from './ops.module.css';

const LABEL_BY_KEY = new Map<string, string>(IMAGE_CHECK_ITEMS.map((item) => [item.key, item.label]));

type Verdict = AiImageCheckOutput['checks'][number]['verdict'];

function VerdictTag({ verdict }: { verdict: Verdict }) {
  const label = AI_IMAGE_CHECK_VERDICT_LABELS[verdict];
  if (verdict === 'doubt') return <StatusTag tone="warning">{label}</StatusTag>;
  return <span className={`${listStyles.badge} ${verdict === 'pass' ? listStyles.badgeOk : ''}`}>{label}</span>;
}

interface OpsAiImageCheckResultProps {
  result: AiImageCheckOutput;
  warnings: string[];
  items: { id: string; name: string; variant?: string | undefined }[];
}

/** Summary, notes from post-processing, then one row per checklist item of the last finished check. */
export function OpsAiImageCheckResult({ result, warnings, items }: OpsAiImageCheckResultProps) {
  const nameById = new Map(items.map((item) => [item.id, item.variant ? `${item.name} (${item.variant})` : item.name]));
  const itemNames = (ids: string[]) => {
    if (ids.length === 0) return AI_IMAGE_CHECK_WHOLE_OUTFIT;
    const names = ids.flatMap((id) => (nameById.has(id) ? [nameById.get(id)!] : []));
    return names.length > 0 ? names.join(', ') : AI_IMAGE_CHECK_ITEM_GONE;
  };
  return (
    <>
      {result.summary ? <p className={styles.stepText}>{result.summary}</p> : null}
      {warnings.map((warning) => (
        <FormError key={warning} tone="warning" message={warning} />
      ))}
      <table className={listStyles.table} role="table">
        <caption className={adminStyles.srOnly}>{AI_IMAGE_CHECK_CAPTION}</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">{AI_IMAGE_CHECK_COLUMNS.check}</th>
            <th scope="col" role="columnheader">{AI_IMAGE_CHECK_COLUMNS.verdict}</th>
            <th scope="col" role="columnheader">{AI_IMAGE_CHECK_COLUMNS.note}</th>
            <th scope="col" role="columnheader">{AI_IMAGE_CHECK_COLUMNS.items}</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {result.checks.map((check) => (
            <tr key={check.key} role="row">
              <td role="cell" data-label={AI_IMAGE_CHECK_COLUMNS.check}>{LABEL_BY_KEY.get(check.key)}</td>
              <td role="cell" data-label={AI_IMAGE_CHECK_COLUMNS.verdict}>
                <VerdictTag verdict={check.verdict} />
              </td>
              <td role="cell" data-label={AI_IMAGE_CHECK_COLUMNS.note}>{check.note}</td>
              <td role="cell" data-label={AI_IMAGE_CHECK_COLUMNS.items}>{itemNames(check.itemIds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
