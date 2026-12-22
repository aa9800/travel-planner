import { useEffect, useRef } from "react";

/** For an open dialog or sheet: moves focus into it, closes on Escape, then puts focus back. */
export function useDialogFocus<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const container = useRef<T>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    container.current?.focus({ preventScroll: true });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close.current();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [open]);

  return container;
}
