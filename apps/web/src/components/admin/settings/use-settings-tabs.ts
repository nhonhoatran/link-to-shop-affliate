'use client';

import { useEffect, useMemo, useState, type RefObject } from 'react';
import type { FieldErrors } from '../validation-messages';
import { firstSettingsTabWithError, settingsTabsWithErrors, type SettingsTabId } from './settings-tabs';

/**
 * Active settings tab, kept in `?tab=` so a reload or a shared link opens the same tab. When a save fails, jumps to the
 * first tab with an error and focuses its first invalid field once that tab has rendered.
 */
export function useSettingsTabs(initialTab: SettingsTabId, formRef: RefObject<HTMLFormElement | null>, errors: FieldErrors) {
  const [active, setActive] = useState<SettingsTabId>(initialTab);
  const [focusRequest, setFocusRequest] = useState(0);
  const errorTabs = useMemo(() => settingsTabsWithErrors(errors), [errors]);

  const select = (tab: SettingsTabId) => {
    setActive(tab);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    // replaceState, not router navigation: the tab is only a view of the same form, so nothing is fetched again.
    window.history.replaceState(window.history.state, '', url);
  };

  useEffect(() => {
    const target = firstSettingsTabWithError(errorTabs);
    if (!target) return;
    setActive(target);
    setFocusRequest((count) => count + 1);
  }, [errorTabs]);

  useEffect(() => {
    if (focusRequest === 0) return;
    formRef.current?.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden]) [aria-invalid="true"]')?.focus();
  }, [focusRequest, formRef]);

  return { active, select, errorTabs };
}
