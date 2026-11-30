import type { OpsContentValues } from './ops-notices';

/**
 * New form values after the TikTok link was edited. The first time a link appears (empty to a value)
 * while the post date is still empty, the date becomes today; the admin can change it afterwards.
 */
export const applyTikTokUrlChange = (values: OpsContentValues, tiktokUrl: string, today: string): OpsContentValues => {
  const firstLink = values.tiktokUrl.trim() === '' && tiktokUrl.trim() !== '';
  const postedAt = firstLink && values.postedAt === '' ? today : values.postedAt;
  return { ...values, tiktokUrl, postedAt };
};
