import type { PublicOutfitDto, PublicSettingsResponse } from '@under30ss/shared';
import { LookbookLayout } from '@/components/lookbook';
import { LookBreadcrumb } from '@/components/public/look-breadcrumb';
import { LookbookCard } from '@/components/public/lookbook-card';
import { PublicPage } from '@/components/public/public-page';
import { RelatedOutfitsSection } from '@/components/public/related-outfits-section';
import { OutfitJsonLdScript } from '@/lib/seo/outfit-json-ld-script';
import { getWebEnv } from '@/lib/web-env';

/** Shared by /look/<slug> and /<number>: both render the same lookbook page. */
export function LookPageBody({ outfit, settings }: { outfit: PublicOutfitDto; settings: PublicSettingsResponse }) {
  return (
    <PublicPage>
      <OutfitJsonLdScript
        outfit={outfit}
        siteUrl={getWebEnv().SITE_URL}
        description={outfit.seoDescription?.trim() || settings.seoDescription}
      />
      <LookBreadcrumb title={outfit.title} />
      <LookbookCard>
        <LookbookLayout outfit={outfit} headingLevel="h1" />
      </LookbookCard>
      <RelatedOutfitsSection count={settings.relatedOutfitsCount} excludeSlug={outfit.slug} />
    </PublicPage>
  );
}
