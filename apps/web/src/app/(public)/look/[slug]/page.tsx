import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LookPageBody } from '@/components/public/look-page-body';
import { getWebEnv } from '@/lib/web-env';
import { buildOutfitMetadata } from '@/lib/seo/build-outfit-metadata';
import { getOutfitBySlug, getPublicSettings } from '@/lib/seo/public-data-loaders';

interface LookPageProps {
  params: Promise<{ slug: string }>;
}

// Not prerendered at build (API may be down): rendered on first request, then cached and
// refreshed by /api/revalidate.
export async function generateMetadata({ params }: LookPageProps): Promise<Metadata> {
  const { slug } = await params;
  const [outfit, settings] = await Promise.all([getOutfitBySlug(slug), getPublicSettings()]);
  if (!outfit) notFound();
  return buildOutfitMetadata({ outfit, settings, siteUrl: getWebEnv().SITE_URL });
}

export default async function LookPage({ params }: LookPageProps) {
  const { slug } = await params;
  const [outfit, settings] = await Promise.all([getOutfitBySlug(slug), getPublicSettings()]);
  if (!outfit) notFound();
  return <LookPageBody outfit={outfit} settings={settings} />;
}
