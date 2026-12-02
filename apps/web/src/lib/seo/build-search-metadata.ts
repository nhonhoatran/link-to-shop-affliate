import type { Metadata } from 'next';
import type { PublicSettingsDto } from '@under30ss/shared';
import { SITE_META_COPY } from '@/components/public/public-copy';
import { SEARCH_COPY } from '@/components/public/search-copy';

interface SearchMetadataInput {
  settings: PublicSettingsDto;
  query: string;
}

/** Search result pages stay out of the index and carry no canonical: every `?q=` would be a thin page. */
export const buildSearchMetadata = ({ settings, query }: SearchMetadataInput): Metadata => ({
  title: `${SEARCH_COPY.metaTitle(query)} | ${settings.siteName}`,
  description: settings.seoDescription.trim() || SITE_META_COPY.fallbackDescription(settings.siteName),
  robots: { index: false, follow: true },
});
