import { useEffectEvent, useLayoutEffect, type RefObject } from "react";

const openDialogs: HTMLElement[] = [];
const focusableSelector =
  'button, input, select, textarea, a[href], [tabindex], [contenteditable="true"]';

function focusableElements(dialog: HTMLElement) {
  return Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector)).filter(
    (element) =>
      element.tabIndex >= 0 && !element.matches(":disabled") && element.getClientRects().length > 0,
  );
}

export function useDialogFocus(
  open: boolean,
  ref: RefObject<HTMLDivElement | null>,
  onClose: () => void,
) {
  const close = useEffectEvent(onClose);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;

    const previousFocus = document.activeElement;
    openDialogs.push(dialog);
    (focusableElements(dialog)[0] ?? dialog).focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (openDialogs.at(-1) !== dialog) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab") return;

      const elements = focusableElements(dialog);
      const activeIndex = elements.indexOf(document.activeElement as HTMLElement);
      const shouldWrap =
        activeIndex < 0 ||
        (event.shiftKey ? activeIndex === 0 : activeIndex === elements.length - 1);
      if (!shouldWrap) return;

      event.preventDefault();
      ((event.shiftKey ? elements.at(-1) : elements[0]) ?? dialog).focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const index = openDialogs.indexOf(dialog);
      const wasTopmost = index === openDialogs.length - 1;
      openDialogs.splice(index, 1);
      if (wasTopmost && previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [open, ref]);
}
