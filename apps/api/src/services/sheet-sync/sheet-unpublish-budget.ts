/**
 * How many pages one run may take off the site, shared by every step (outfits, collections), so a mistyped Sheet
 * cannot unpublish `limit` outfits and then `limit` collections on top.
 */
export interface UnpublishBudget {
  readonly limit: number;
  readonly remaining: number;
  /** All or nothing: reserves `count` when that many are left and returns true; otherwise reserves nothing and returns false. */
  reserve(count: number): boolean;
}

export const createUnpublishBudget = (limit: number): UnpublishBudget => {
  let remaining = limit;
  return {
    limit,
    get remaining() {
      return remaining;
    },
    reserve(count) {
      if (count > remaining) return false;
      remaining -= count;
      return true;
    },
  };
};
