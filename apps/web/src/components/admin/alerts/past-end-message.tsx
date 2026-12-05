import Link from 'next/link';
import { BACK_TO_FIRST_PAGE, PAGE_PAST_END } from './alerts-copy';

/** Empty page reached past the last one (hand-edited URL or items gone since): say so instead of "all clear". */
export function PastEndMessage({ firstPageHref }: { firstPageHref: string }) {
  return (
    <>
      {PAGE_PAST_END}. <Link href={firstPageHref}>{BACK_TO_FIRST_PAGE}</Link>
    </>
  );
}
