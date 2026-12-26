'use client';

import { Menu, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SHELL_COPY } from './public-copy';
import styles from './site-header.module.css';

/** On phones a feed takes the whole screen, so the site header folds into this button (CSS shows it only there). */
export function FeedMenuToggle({ controls }: { controls: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => () => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <>
      {/* Covers the outfit frames too: a tap inside a frame never reaches this document. */}
      {open ? <div className={styles.menuBackdrop} onClick={() => setOpen(false)} /> : null}
      <button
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
