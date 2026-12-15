import { useEffect } from 'react';

/**
 * When an alert opens a screen at one shift or request, scroll that item (marked with
 * data-focus="true") into the middle of the screen once it has rendered.
 */
export function useScrollToFocus(focusKey: string | null | undefined) {
  useEffect(() => {
    if (!focusKey) return;
    const el = document.querySelector<HTMLElement>('[data-focus="true"]');
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [focusKey]);
}

/** The ring that marks the item an alert pointed to. */
export const FOCUS_RING = 'ring-2 ring-primary ring-offset-2 ring-offset-surface';
