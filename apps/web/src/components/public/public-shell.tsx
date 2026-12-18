import type { ReactNode } from 'react';
import type { FooterInput, PublicAnnouncementDto } from '@under30ss/shared';
import { getPublicSettings } from '@/lib/seo/public-data-loaders';
import { GoogleAnalytics } from './google-analytics';
import { NAV_LABELS, SHELL_COPY } from './public-copy';
import { buildPublicNavItems, type PublicNavItem } from './public-nav-items';
import { SiteAnnouncementBar } from './site-announcement-bar';
import { SiteFooter } from './site-footer';
import { SiteHeader } from './site-header';
import styles from './public-shell.module.css';

interface ShellSettings {
  siteName: string;
  ga4MeasurementId?: string | undefined;
  contactEmail?: string | undefined;
  contactPhone?: string | undefined;
  description: string;
  navItems: PublicNavItem[];
  footer: FooterInput;
  announcement: PublicAnnouncementDto | null;
}

/** The 404 page renders this too, so a failing settings call must not take the whole page down. */
async function loadShellSettings(): Promise<ShellSettings> {
  try {
    const settings = await getPublicSettings();
    return {
      siteName: settings.siteName,
      ga4MeasurementId: settings.ga4MeasurementId,
      contactEmail: settings.contactEmail,
      contactPhone: settings.contactPhone,
      description: settings.seoDescription,
      navItems: buildPublicNavItems(settings),
      footer: settings.footer ?? { columns: [], social: [] },
      announcement: settings.announcement ?? null,
    };
  } catch (error) {
    console.error('Failed to load public settings for the shell', error);
    return {
      siteName: NAV_LABELS.home,
      description: '',
      navItems: buildPublicNavItems(),
      footer: { columns: [], social: [] },
      announcement: null,
    };
  }
}

export async function PublicShell({ children, enableAnalytics = false }: { children: ReactNode; enableAnalytics?: boolean }) {
  const { ga4MeasurementId, siteName, description, navItems, footer, announcement, contactEmail, contactPhone } = await loadShellSettings();
  return (
    <div className={styles.shell}>
      {enableAnalytics && <GoogleAnalytics measurementId={ga4MeasurementId} />}
      <a href="#main" className={styles.skipLink}>
        {SHELL_COPY.skipLink}
      </a>
      {announcement ? <SiteAnnouncementBar announcement={announcement} /> : null}
      <SiteHeader siteName={siteName} navItems={navItems} />
      <main id="main" tabIndex={-1} className={styles.main}>
        {children}
      </main>
      <div className={styles.footerSlot}>
        <SiteFooter siteName={siteName} description={description} navItems={navItems} footer={footer} contactEmail={contactEmail} contactPhone={contactPhone} />
      </div>
    </div>
  );
}
