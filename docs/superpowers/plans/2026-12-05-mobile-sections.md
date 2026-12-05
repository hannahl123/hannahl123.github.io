# Collapsible Sections on Phones Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On phones (≤640px), the home page's work / about / contact sections become tap-to-open `<details>` dropdowns, with work first and open. Desktop is unchanged.

**Architecture:**
- A `Fold.astro` wrapper turns each section's prompt line into a `<summary>`.
- `src/lib/folds.ts` decides which sections start open, and on desktop holds every section open. It also opens a section when it's targeted by a link or `#hash`. It runs through `onPage()` so it survives in-page navigation.
- Phone-only order comes from CSS `order` (the DOM order is unchanged).

**Tech Stack:** Astro 7, Tailwind v4, Vitest, playwright-core scratch check against `astro preview` on port 4329.

**Spec:** `docs/superpowers/specs/2026-12-05-mobile-sections-design.md`

## Global Constraints
- Breakpoint is `max-width: 640px` for phones; desktop (>640px) is unchanged: same order, always open, no arrows, and the prompt lines aren't clickable.
- Phone order: whoami (not collapsible), `cat work.log` (open), `cat about.md` (closed), contact (closed). The sticky bar reads `~/work ~/about ~/projects ~/contact`.
- Nothing is remembered between visits. A `#about`, `#work` or `#contact` hash, or a tap on its sticky-bar link, opens that section.
- Theme tokens only; reduced motion respected; terminal mode untouched. Stage only the files named here (never `deploys.yml` or `.gitignore`). Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus
1. **Desktop first paint:** about and contact must never flash closed on a desktop load. Covered by `folds-check` "desktop all open at first paint".
2. **Rotating or resizing a phone to desktop width:** every section opens and can't be closed. Covered by `folds-check` "resize to desktop opens all".
3. **Tapping `~/contact` while contact is closed:** it opens and scrolls into view, rather than scrolling to a collapsed line. Covered by `folds-check` "sticky link opens section".
4. **Returning home through in-page navigation:** the defaults apply again (work open, others closed). Covered by `folds-check` "after navigation".
5. **Keyboard:** Enter/Space on a focused summary toggles it on phones, and does nothing on desktop. Covered by `folds-check` "keyboard toggle".

---

### Task 1: Collapsible sections

**Files:**
- Create: `src/components/read/Fold.astro`, `src/lib/folds.ts`, `src/lib/folds.test.ts`
- Modify:
  - `src/components/read/About.astro`, `Work.astro`, `Contact.astro`: wrap their content in `<Fold>`
  - `src/pages/index.astro`: add the `read-sections` class to the sections wrapper and call the init script
  - `src/components/read/SectionIndex.astro`: put work first on phones (`max-sm:-order-1` on its `<li>`)
  - `src/styles/global.css`

**Interfaces:**
- `<Fold id cmd open?>`: renders `<section id={id} class="scroll-mt-24"><details class="fold" data-fold open={open}><summary class="fold-head"><Prompt cmd={cmd} /></summary><div class="fold-body"><slot/></div></details></section>`.
  - Work passes `open`. About and contact don't, so a phone without JS gets the right defaults natively.
  - An inline `<script is:inline>` right after the sections in `index.astro` opens every `[data-fold]` when `matchMedia("(min-width: 641px)")` matches, before first paint.
- `src/lib/folds.ts`:
  - `shouldStartOpen(id: string, opts: { phone: boolean; hash: string }): boolean`. Returns true when `!phone`, or `id === "work"`, or `hash === "#" + id`.
  - `initFolds(): void`. Applies `shouldStartOpen` to every `[data-fold]`. On desktop, `preventDefault` on summary clicks (which also covers keyboard). On crossing to desktop (a `matchMedia` change listener, bound once), opens all. A capture-phase click on `a[href^="#"]` whose target holds a fold opens it before the browser scrolls. On `hashchange`, opens the target.
- CSS (`global.css`):
  - Summary: hide the native marker, show a `▸` that rotates 90° when `[open]`, and fade/slide the body in (0.2s) on open.
  - At ≥641px: no arrow, and `cursor: default` on the summary.
  - At ≤640px: `.read-sections` is a flex column with `gap: 2.5rem`, with `#whoami` order -2 and `#work` order -1. (Check `Whoami.astro` for its id; if it has none, add `id="whoami"`.)

- [ ] **Step 1: Write the failing test `folds.test.ts`.** Cases:
  - `shouldStartOpen("about", {phone:false, hash:""})` → true
  - `shouldStartOpen("work", {phone:true, hash:""})` → true
  - `shouldStartOpen("about", {phone:true, hash:""})` → false
  - `shouldStartOpen("about", {phone:true, hash:"#about"})` → true
  - `shouldStartOpen("contact", {phone:true, hash:"#about"})` → false
- [ ] **Step 2: Run** `npx vitest run src/lib/folds.test.ts`. Expected: FAIL (the module is missing).
- [ ] **Step 3: Write `$S/folds-check.cjs`** (scratchpad) with these PASS lines, and run it against the current build to see it fail:
  - "phone defaults": at 360×740, the `details` open state is work=true, about=false, contact=false. The visual order of the tops is whoami < work < about < contact. The sticky bar text starts with `~/work`. The page height is at least 30% shorter than on the old build: record `document.documentElement.scrollHeight` before the change.
  - "tap toggles": tapping the about summary opens it; tapping again closes it.
  - "sticky link opens section": tapping `~/contact` → contact open, and its top is within the viewport.
  - "hash opens": loading `/#about` at 360px → about open.
  - "keyboard toggle": focus the about summary and press Enter → it opens.
  - "desktop all open at first paint": at 1280×800, a MutationObserver installed via `addInitScript` sees no `[data-fold]` without `open` once DOMContentLoaded fires. Clicking a summary leaves it open. No arrow is visible (the `::before` content is "none", or `display: none`).
  - "resize to desktop opens all": at 360px, then `setViewportSize(1280×800)` → all open.
  - "after navigation": open contact at 360px, go to /projects and back via links → work open, contact closed.
  - "terminal mode unaffected": terminal mode → `#read` is not displayed.
- [ ] **Step 4: Implement** `Fold.astro`, `folds.ts` (wired into `index.astro` via `<script>import { onPage } …; import { initFolds } …; onPage(initFolds)</script>`), the inline first-paint script, the section edits, the SectionIndex order, and the CSS.
- [ ] **Step 5: Run** `npx vitest run src/lib/folds.test.ts`. Expected: PASS. Then `npm run build` and `node $S/folds-check.cjs`: all PASS. Screenshot `$S/folds-360.png` and check by eye in both themes.
- [ ] **Step 6: Re-run** `nav-check.cjs`, `vinyl-check.cjs` and `fixes-check.cjs`: all PASS (the section index link `a[href="/projects"]` still works). Run `npm test && npx astro check`: green.
- [ ] **Step 7: Commit**

```bash
git add src/components/read/Fold.astro src/lib/folds.ts src/lib/folds.test.ts src/components/read/About.astro src/components/read/Work.astro src/components/read/Contact.astro src/components/read/Whoami.astro src/pages/index.astro src/components/read/SectionIndex.astro src/styles/global.css
git commit -m "feat: collapsible sections on phones, work experience first"
```
