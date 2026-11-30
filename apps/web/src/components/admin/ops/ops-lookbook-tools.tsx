import { buildMappingTsv, type MappingItem } from '@/lib/ops/ops-mapping-tsv';
import { CopyTextButton } from '../copy-text-button';
import { MAPPING_COPIED_MESSAGE, MAPPING_COPY_LABEL } from './ops-copy';

interface OpsLookbookToolsProps {
  number: number | undefined;
  items: readonly MappingItem[];
}

/** Under the lookbook milestone: the mapping rows to paste back into the Sheet. The poster page link lives in the page toolbar. */
export function OpsLookbookTools({ number, items }: OpsLookbookToolsProps) {
  return <CopyTextButton text={buildMappingTsv(number, items)} label={MAPPING_COPY_LABEL} copiedMessage={MAPPING_COPIED_MESSAGE} />;
}
