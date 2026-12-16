import { watch, type Ref } from "vue";

export function useDropdownPosition(
  opened: Ref<boolean>,
  dialog: Readonly<Ref<HTMLDialogElement | null>>,
  getAnchor: () => HTMLElement | null | undefined,
) {
  watch(
    opened,
    (visible, _, cleanup) => {
      const anchor = getAnchor();
      const panel = dialog.value;
      if (!visible || !anchor || !panel) return;
      const update = () => position(anchor, panel);
      const observer = new ResizeObserver(update);
      observer.observe(panel);
      const controller = new AbortController();
      for (const target of [window, window.visualViewport]) {
        target?.addEventListener("resize", update, { signal: controller.signal });
      }
      cleanup(() => {
        observer.disconnect();
        controller.abort();
      });
      update();
    },
    { flush: "post" },
  );
}

function position(anchor: HTMLElement, panel: HTMLDialogElement) {
  const rect = anchor.getBoundingClientRect();
  const viewport = window.visualViewport;
  const top = viewport?.offsetTop ?? 0;
  const left = viewport?.offsetLeft ?? 0;
  const bottom = top + (viewport?.height ?? window.innerHeight);
  const right = left + (viewport?.width ?? window.innerWidth);
  const edge = 12;
  const gap = 8;
  const openAbove =
    rect.bottom + gap + panel.offsetHeight > bottom - edge &&
    rect.top - top >= panel.offsetHeight + gap + edge;
  const targetTop = openAbove ? rect.top - gap - panel.offsetHeight : rect.bottom + gap;
  panel.style.setProperty(
    "--dropdown-top",
    `${Math.max(top + edge, Math.min(targetTop, bottom - panel.offsetHeight - edge))}px`,
  );
  panel.style.setProperty(
    "--dropdown-left",
    `${Math.max(left + edge, Math.min(rect.right - panel.offsetWidth, right - panel.offsetWidth - edge))}px`,
  );
}
