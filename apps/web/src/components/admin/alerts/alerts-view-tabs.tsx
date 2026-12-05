import Link from 'next/link';
import styles from '../admin.module.css';
import { VIEW_LABELS } from './alerts-copy';
import { ALERTS_VIEWS, buildAlertsHref, type AlertsPageQuery } from './alerts-query';
import alertStyles from './alerts.module.css';

export interface ChipLink {
  key: string;
  label: string;
  href: string;
  current: boolean;
}

/** A row of links where the open one is filled; each is a plain GET link so it works without JavaScript. */
export function ChipLinks({ label, items }: { label: string; items: ChipLink[] }) {
  return (
    <nav aria-label={label} className={alertStyles.chips}>
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          className={`${styles.btn} ${styles.btnSecondary} ${alertStyles.chip}`}
          aria-current={item.current ? 'page' : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function AlertsViewTabs({ query }: { query: AlertsPageQuery }) {
  return (
    <ChipLinks
      label="Chế độ xem"
      items={ALERTS_VIEWS.map((view) => ({
        key: view,
        label: VIEW_LABELS[view],
        href: buildAlertsHref(query, { view }),
        current: query.view === view,
      }))}
    />
  );
}
