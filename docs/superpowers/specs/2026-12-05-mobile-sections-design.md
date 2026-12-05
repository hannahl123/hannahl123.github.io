# Collapsible sections on phones

## Intent
On phones the home page (read mode) is too long to scroll, and Hannah wants work experience to
come first. Make each section a tap-to-open dropdown, with work first and open.

## What the visitor sees (phones, ≤640px)
- The intro (`whoami`: name, status, resume and social buttons) stays as it is today and is not collapsible.
- Then these sections, in this order. Each section's prompt line is the tap target, with a ▸/▾ arrow:
  1. `cat work.log`: **open** on load
  2. `cat about.md`: closed
  3. contact: closed
- Any number of sections can be open at once.
- Tapping a link in the sticky bar (`~/work`, `~/about`, `~/contact`) opens that section and
  scrolls to it. The bar shows work first too: `~/work ~/about ~/projects ~/contact`. A URL with `#about`
  opens that section on load.
- Nothing is remembered between visits; work starts open every time.

## Desktop (>640px)
Unchanged: same order, always expanded, no arrows, and the prompt lines aren't clickable.

## Approaches
- **A. Tap-to-open sections (chosen):** keeps the terminal look (the prompt line is the
  dropdown). It uses the browser's built-in `<details>`, so it works with screen readers and without JavaScript
  (all sections open).
- B. Tabs, one section at a time: rejected. It reads like an app, and you can't see two sections at once.
- C. Only one section open at a time: rejected. The page jumps when another section closes.

## Constraints
- Theme tokens only; light theme works; reduced motion respected.
- Terminal mode is untouched. Must keep working after in-page navigation (ClientRouter, use `onPage`).
- Existing tests pass; browser-check phone and desktop.

## Builder's calls
- Breakpoint `max-width: 640px`, matching the rest of the site. Phone-only order via CSS
  (desktop DOM order unchanged).
- Open/close animation (short height/fade), and whether section gaps shrink on phones.
- How desktop is held open (e.g. force `open` above the breakpoint and ignore toggles).
