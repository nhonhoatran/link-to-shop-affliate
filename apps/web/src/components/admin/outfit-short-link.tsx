import styles from './admin.module.css';
import { CopyTextButton } from './copy-text-button';

interface OutfitShortLinkProps {
  /** Saved outfit number as text; empty renders nothing. */
  number: string;
  /** Public site origin (SITE_URL, no trailing slash): the admin may be opened on another host than the public site. */
  origin: string;
}

/** Public short link `<origin>/<number>` with a copy button; renders nothing without a saved number. */
export function OutfitShortLink({ number, origin }: OutfitShortLinkProps) {
  if (!number) return null;
  const link = `${origin.replace(/\/+$/, '')}/${number}`;

  return (
    <div>
      <p className={styles.hint}>
        Link ngắn: <span data-short-link>{link}</span>
      </p>
      <CopyTextButton text={link} label="Sao chép link" />
    </div>
  );
}
