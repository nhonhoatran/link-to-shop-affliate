import type { ProductImageResultDto } from '@under30ss/shared';
import styles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { StatusTag } from '../field-error';
import { IMAGE_STATUS_LABELS, isImageDone } from './product-image-copy';
import productStyles from './products.module.css';

function ResultStatus({ status }: Pick<ProductImageResultDto, 'status'>) {
  const label = IMAGE_STATUS_LABELS[status];
  if (isImageDone(status)) return <span className={`${listStyles.badge} ${listStyles.badgeOk}`}>{label}</span>;
  return <StatusTag tone={status === 'error' ? 'error' : 'warning'}>{label}</StatusTag>;
}

function ResultTable({ caption, results }: { caption: string; results: ProductImageResultDto[] }) {
  return (
    <table className={listStyles.table} role="table">
      <caption className={styles.srOnly}>{caption}</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">Mã SP</th>
          <th scope="col" role="columnheader">Kết quả</th>
          <th scope="col" role="columnheader">Ảnh trên Drive</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {results.map((result) => (
          <tr key={result.code} role="row">
            <td role="cell" data-label="Mã SP">{result.code}</td>
            <td role="cell" data-label="Kết quả">
              <ResultStatus status={result.status} />
              {result.message ? <p className={styles.hint}>{result.message}</p> : null}
            </td>
            <td role="cell" data-label="Ảnh trên Drive">
              {result.url ? (
                <a href={result.url} target="_blank" rel="noopener noreferrer" className={listStyles.titleLink} aria-label={`Mở ảnh ${result.code} trên Drive`}>
                  Mở ảnh
                </a>
              ) : (
                'Chưa có'
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Rows to act on are always visible; finished ones stay folded so the product list below is not pushed away. */
export function ProductImageResults({ results }: { results: ProductImageResultDto[] }) {
  const problems = results.filter(({ status }) => !isImageDone(status));
  const done = results.filter(({ status }) => isImageDone(status));
  return (
    <>
      {problems.length > 0 ? <ResultTable caption="Ảnh cần xem lại" results={problems} /> : null}
      {done.length > 0 ? (
        <details>
          <summary className={productStyles.resultSummary}>Xem {done.length} ảnh đã ổn</summary>
          <ResultTable caption="Ảnh đã ổn" results={done} />
        </details>
      ) : null}
    </>
  );
}
