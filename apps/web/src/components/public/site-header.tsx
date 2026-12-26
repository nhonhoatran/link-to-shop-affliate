import Link from 'next/link';
import { Suspense } from 'react';
import { SEARCH_PAGE_PATH } from '@under30ss/shared';
import { FeedMenuToggle } from './feed-menu-toggle';
import { HEADER_SEARCH_ID, HeaderSearchForm } from './header-search-form';
import { HideOnScrollHeader } from './hide-on-scroll-header';
import { SHELL_COPY } from './public-copy';
import { HOME_PATH, type PublicNavItem } from './public-nav-items';
import { PublicNavLinks } from './public-nav-links';
import { PublicSearchForm } from './public-search-form';
import { SEARCH_COPY } from './search-copy';
import styles from './site-header.module.css';

const HEADER_PANEL_ID = 'site-header-panel';

interface SiteHeaderProps {
  siteName: string;
  navItems: readonly PublicNavItem[];
}

export function SiteHeader({ siteName, navItems }: SiteHeaderProps) {
  return (
    <HideOnScrollHeader className={styles.header}>
      <FeedMenuToggle controls={HEADER_PANEL_ID} />
      <div id={HEADER_PANEL_ID} className={styles.inner}>
        <Link href={HOME_PATH} className={styles.brand}>
          {siteName}
        </Link>
        <PublicNavLinks
          items={navItems}
          label={SHELL_COPY.mainNav}
          className={styles.nav}
          linkClassName={styles.navLink}
        />
        <div className={styles.search}>
          {/* Reading the keyword from the URL must not make the whole page render on the client. */}
          <Suspense fallback={<PublicSearchForm id={HEADER_SEARCH_ID} action={SEARCH_PAGE_PATH} label={SEARCH_COPY.label} placeholder={SEARCH_COPY.label} />}>
            <HeaderSearchForm />
          </Suspense>
        </div>
      </div>
    </HideOnScrollHeader>
  );
}
