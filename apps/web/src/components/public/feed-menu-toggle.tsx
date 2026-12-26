'use client';

import { Menu, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { SHELL_COPY } from './public-copy';
import styles from './site-header.module.css';

/** On phones a feed takes the whole screen, so the site header folds into this button (CSS shows it only there). */
export function FeedMenuToggle({ controls }: { controls: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => () => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const button = buttonRef.current;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button?.focus();
    };
    // Turning the phone can bring the full header back, which has no button to close anything with.
    const onResize = () => {
      if (button && getComputedStyle(button).display === 'none') setOpen(false);
    };
    const header = button?.closest('header');
    // A link to the page already open changes no path.
    const onHeaderClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a')) setOpen(false);
    };
    const covered = Array.from(header?.parentElement?.children ?? []).filter((element) => element !== header && !element.hasAttribute('inert'));
    covered.forEach((element) => element.setAttribute('inert', ''));
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    header?.addEventListener('click', onHeaderClick);
    return () => {
      covered.forEach((element) => element.removeAttribute('inert'));
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      header?.removeEventListener('click', onHeaderClick);
    };
  }, [open]);

  return (
    <>
      {/* Covers the outfit frames too: a tap inside a frame never reaches this document. */}
      {open ? <div className={styles.menuBackdrop} onClick={() => setOpen(false)} /> : null}
      <button
        ref={buttonRef}
        type="button"
        className={styles.menuToggle}
        aria-label={open ? SHELL_COPY.closeMenu : SHELL_COPY.openMenu}
        aria-expanded={open}
        aria-controls={controls}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X aria-hidden="true" focusable="false" /> : <Menu aria-hidden="true" focusable="false" />}
      </button>
    </>
  );
}
