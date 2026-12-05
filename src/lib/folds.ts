// Home page sections as tap-to-open dropdowns on phones (work open, the rest closed);
// on desktop every section is always open. Re-applied after each in-page navigation;
// going Back/Forward to the home page brings back what was open and the scroll position.
import type { TransitionBeforePreparationEvent } from "astro:transitions/client";

const PHONE = "(max-width: 640px)";

export function shouldStartOpen(id: string, opts: { phone: boolean; hash: string }): boolean {
  return !opts.phone || id === "work" || opts.hash === `#${id}`;
}

const isPhone = () => matchMedia(PHONE).matches;
const folds = () => [...document.querySelectorAll<HTMLDetailsElement>("[data-fold]")];
const foldFor = (hash: string) =>
  hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1)))?.querySelector<HTMLDetailsElement>("[data-fold]") : null;

/** Desktop prompt lines aren't toggles, so they aren't keyboard stops either. */
const syncTabStops = () => {
  const tab = isPhone() ? 0 : -1;
  document.querySelectorAll<HTMLElement>("[data-fold] > summary").forEach((s) => (s.tabIndex = tab));
};

// What the home page looked like when we last left it, for Back/Forward.
let left: { open: Record<string, boolean>; y: number } | null = null;
let returning = false;

let bound = false;
function bindOnce() {
  if (bound) return;
  bound = true;
  // Desktop: the prompt lines aren't toggles (covers Enter/Space too, which fire click).
  document.addEventListener("click", (e) => {
    const summary = (e.target as Element).closest?.("[data-fold] > summary");
    if (summary && !isPhone()) e.preventDefault();
  });
  // A link to a section opens it before the browser scrolls there.
  document.addEventListener(
    "click",
    (e) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]');
      const fold = a && foldFor(a.hash);
      if (fold) fold.open = true;
    },
    true,
  );
  addEventListener("hashchange", () => {
    const fold = foldFor(location.hash);
    if (fold) fold.open = true;
  });
  // Growing past phone width (e.g. rotating a tablet): everything opens.
  matchMedia(PHONE).addEventListener("change", (e) => {
    if (!e.matches) folds().forEach((d) => (d.open = true));
    syncTabStops();
  });
  document.addEventListener("astro:before-preparation", (e) => {
    const ev = e as TransitionBeforePreparationEvent;
    if (folds().length) {
      left = { open: Object.fromEntries(folds().map((d) => [d.parentElement!.id, d.open])), y: scrollY };
    }
    returning = ev.navigationType === "traverse";
  });
}

export function initFolds(): void {
  bindOnce();
  syncTabStops();
  if (!folds().length) return;
  if (returning && left && isPhone()) {
    for (const d of folds()) d.open = left.open[d.parentElement!.id] ?? d.open;
    window.scrollTo(0, left.y); // the router restored scroll on the default layout
  } else {
    const opts = { phone: isPhone(), hash: location.hash };
    for (const d of folds()) d.open = shouldStartOpen(d.parentElement!.id, opts);
  }
  returning = false;
}
