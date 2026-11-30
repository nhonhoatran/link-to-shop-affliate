import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { parseOutfitNumber } from '@under30ss/shared';
import { LookPageBody } from '@/components/public/look-page-body';
import { getWebEnv } from '@/lib/web-env';
import { buildOutfitMetadata } from '@/lib/seo/build-outfit-metadata';
import { getOutfitByNumber, getPublicSettings } from '@/lib/seo/public-data-loaders';

interface NumberPageProps {
  params: Promise<{ number: string }>;
}

/** Short link from the TikTok pinned comment: same page as /look/<slug>, canonical stays /look/<slug>. */
const loadOutfit = async (raw: string) => {
  const outfitNumber = parseOutfitNumber(raw);
  if (outfitNumber === null) notFound();
  const [outfit, settings] = await Promise.all([getOutfitByNumber(outfitNumber), getPublicSettings()]);
  if (!outfit) notFound();
  return { outfit, settings };
};

export async function generateMetadata({ params }: NumberPageProps): Promise<Metadata> {
  const { outfit, settings } = await loadOutfit((await params).number);
  return buildOutfitMetadata({ outfit, settings, siteUrl: getWebEnv().SITE_URL });
}

export default async function OutfitNumberPage({ params }: NumberPageProps) {
  const { outfit, settings } = await loadOutfit((await params).number);
  return <LookPageBody outfit={outfit} settings={settings} />;
}
