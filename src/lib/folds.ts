// Home page sections as tap-to-open dropdowns on phones (work open, the rest closed);
// on desktop every section is always open. Re-applied after each in-page navigation.
const PHONE = "(max-width: 640px)";

export function shouldStartOpen(id: string, opts: { phone: boolean; hash: string }): boolean {
  return !opts.phone || id === "work" || opts.hash === `#${id}`;
}

const isPhone = () => matchMedia(PHONE).matches;
const folds = () => [...document.querySelectorAll<HTMLDetailsElement>("[data-fold]")];
const foldFor = (hash: string) =>
  hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1)))?.querySelector<HTMLDetailsElement>("[data-fold]") : null;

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
  });
}

export function initFolds(): void {
  bindOnce();
  const opts = { phone: isPhone(), hash: location.hash };
  for (const d of folds()) d.open = shouldStartOpen(d.closest("section")?.id ?? "", opts);
}
