// Per-page setup that survives in-page navigation (Astro's ClientRouter).
import { readTheme } from "./theme";
import { readMode } from "./mode";

// A page swap replaces every <html> attribute with the new page's defaults: put back what
// the inline head script set on first load (js, theme, read/terminal mode). Registered when
// this module first runs, so it always fires before any onPage() setup that reads them.
document.addEventListener("astro:after-swap", () => {
  const root = document.documentElement;
  root.classList.replace("no-js", "js");
  let storage: Storage | undefined;
  try {
    storage = localStorage;
  } catch {}
  root.dataset.theme = readTheme(storage, matchMedia("(prefers-color-scheme: dark)").matches);
  root.dataset.mode = document.querySelector("[data-mode-btn]") ? readMode() : "read";
});

/** Run per-page setup now (the module runs once the page is parsed, without waiting for
 *  images, fonts or analytics) and again after every in-page navigation swaps in new content. */
export function onPage(fn: () => void): void {
  fn();
  document.addEventListener("astro:after-swap", fn);
}
