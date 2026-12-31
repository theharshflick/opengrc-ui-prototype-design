import { useEffect } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function isBackdropElement(el: HTMLElement): boolean {
  const ariaLabel = (el.getAttribute('aria-label') ?? '').toLowerCase();
  if (ariaLabel.includes('backdrop')) return true;
  const cls = typeof el.className === 'string' ? el.className : '';
  return cls.includes('fixed') && cls.includes('inset-0') && el.tagName === 'BUTTON';
}

function isVisible(el: HTMLElement): boolean {
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  if (el.closest('[hidden], [aria-hidden="true"]')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return el.getClientRects().length > 0;
}

function getTabbableElements(dialog: HTMLElement): HTMLElement[] {
  const nodes = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => {
    if (el.tabIndex < 0) return false;
    if (isBackdropElement(el)) return false;
    return isVisible(el);
  });
}

function getOpenModalDialogs(): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]'),
  ).filter((el) => isVisible(el));
}

/**
 * Centralized keyboard focus manager for all modal dialogs (`role="dialog" aria-modal="true"`).
 *
 * - Captures the triggering element when a modal opens and restores focus when it closes.
 * - Moves initial focus inside the modal (preserving explicit `autoFocus` targets).
 * - Traps `Tab` / `Shift+Tab` inside the topmost open modal, skipping invisible backdrop buttons.
 * - Leaves each dialog's existing `Escape` and backdrop handlers untouched.
 */
export function useGlobalDialogFocusManager(): void {
  useEffect(() => {
    const openers = new Map<HTMLElement, HTMLElement | null>();
    let stack: HTMLElement[] = [];

    const focusDialogIfNeeded = (dialog: HTMLElement) => {
      const active = document.activeElement as HTMLElement | null;
      if (active && dialog.contains(active) && !isBackdropElement(active)) {
        return;
      }
      const tabbables = getTabbableElements(dialog);
      const target = tabbables[0] ?? dialog;
      if (target === dialog && !dialog.hasAttribute('tabindex')) {
        dialog.setAttribute('tabindex', '-1');
      }
      try {
        target.focus({ preventScroll: true });
      } catch {
        target.focus();
      }
    };

    const reconcile = () => {
      const currentDialogs = getOpenModalDialogs();
      const currentSet = new Set(currentDialogs);

      // Handle closed dialogs (restore focus from the most recently closed topmost dialog)
      const closed: HTMLElement[] = [];
      for (let i = stack.length - 1; i >= 0; i--) {
        const d = stack[i];
        if (!currentSet.has(d)) {
          closed.push(d);
        }
      }

      const prevTop = stack[stack.length - 1];
      let restoreTarget: HTMLElement | null = null;
      for (const d of closed) {
        const opener = openers.get(d) ?? null;
        openers.delete(d);
        if (d === prevTop && opener) {
          restoreTarget = opener;
        }
      }

      // Preserve order of still-open dialogs and append newly opened ones
      const nextStack = stack.filter((d) => currentSet.has(d));
      const nextSet = new Set(nextStack);
      let newlyOpened: HTMLElement | null = null;

      for (const d of currentDialogs) {
        if (!nextSet.has(d)) {
          const active = document.activeElement as HTMLElement | null;
          openers.set(
            d,
            active && active !== document.body && !d.contains(active) ? active : null,
          );
          nextStack.push(d);
          newlyOpened = d;
        }
      }

      stack = nextStack;

      if (newlyOpened) {
        const targetDialog = newlyOpened;
        window.requestAnimationFrame(() => {
          if (targetDialog.isConnected && getOpenModalDialogs().includes(targetDialog)) {
            focusDialogIfNeeded(targetDialog);
          }
        });
      } else if (restoreTarget) {
        const toRestore = restoreTarget;
        window.requestAnimationFrame(() => {
          if (
            toRestore.isConnected &&
            !toRestore.hasAttribute('disabled') &&
            isVisible(toRestore)
          ) {
            try {
              toRestore.focus({ preventScroll: true });
            } catch {
              toRestore.focus();
            }
          }
        });
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || stack.length === 0) return;

      const topDialog = stack[stack.length - 1];
      if (!topDialog || !topDialog.isConnected) return;

      const tabbables = getTabbableElements(topDialog);
      if (tabbables.length === 0) {
        event.preventDefault();
        if (!topDialog.hasAttribute('tabindex')) {
          topDialog.setAttribute('tabindex', '-1');
        }
        topDialog.focus();
        return;
      }

      const first = tabbables[0];
      const last = tabbables[tabbables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (!active || !topDialog.contains(active) || isBackdropElement(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const observer = new MutationObserver(reconcile);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('keydown', handleKeyDown);
    reconcile();

    return () => {
      observer.disconnect();
      document.removeEventListener('keydown', handleKeyDown);
      openers.clear();
      stack = [];
    };
  }, []);
}
