import type { Locator, Page } from '@playwright/test';
import { FEED_SLIDE } from './feed-helpers';

export const firstSlide = (page: Page): Locator => page.locator(FEED_SLIDE).first();
