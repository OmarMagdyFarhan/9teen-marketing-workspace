import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

interface AccessibleDialogProps {
  labelledBy: string;
  describedBy?: string;
  onRequestClose: () => void;
  children: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  restoreFocusRef?: RefObject<HTMLElement | null>;
  closeOnBackdrop?: boolean;
}

const FOCUSABLE_SELECTOR = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export function AccessibleDialog({
  labelledBy,
  describedBy,
  onRequestClose,
  children,
  initialFocusRef,
  restoreFocusRef,
  closeOnBackdrop = true,
}: AccessibleDialogProps) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRequestRef = useRef(onRequestClose);
  closeRequestRef.current = onRequestClose;

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const previousFocus = restoreFocusRef?.current || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusable = () => Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      .filter((element) => element.getClientRects().length > 0);
    const frame = window.requestAnimationFrame(() => {
      const target = initialFocusRef?.current;
      if (target?.isConnected) target.focus();
      else (focusable()[0] || panel).focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        closeRequestRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const items = focusable();
      if (!items.length) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !panel.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      const target = restoreFocusRef?.current || previousFocus;
      if (target?.isConnected) target.focus();
    };
  }, [initialFocusRef, restoreFocusRef]);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) closeRequestRef.current();
      }}
    >
      <section
        ref={panelRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
      >
        {children}
      </section>
    </div>
  );
}
