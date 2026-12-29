# MOTION.md: smoothness spec

Companion to DESIGN.md. DESIGN.md wins on conflict. Rules here are distilled from the principles behind emilkowalski/skills (incl. apple-design), kylezantos/design-motion-principles and owl-listener animation-principles. They were taken from search-snippet-level info, not from reading the repos, so verify against the SKILL.md files before treating them as quotes.

---

## 1. Tokens (add to `:root`, use everywhere)

```css
--ease: cubic-bezier(0.22, 1, 0.36, 1); /* default; tightened at 120/144/240Hz */
--ease-theme: cubic-bezier(0.37, 0, 0.63, 1); /* ambient breathing only */
--ease-sheet: cubic-bezier(0.32, 0.72, 0, 1); /* smooth iOS-like sheet curve */
--motion-scale: 1;           /* set passively by display Hz detector */
--dur-press: calc(120ms * var(--motion-scale, 1));         /* press / active feedback */
--dur-hover: calc(200ms * var(--motion-scale, 1));         /* hover, color, small shifts */
--dur-reveal: calc(300ms * var(--motion-scale, 1));        /* entrance */
--dur-theme: calc(600ms * var(--motion-scale, 1));         /* theme switch & derived toggle morph */
--dur-sheet-open: calc(320ms * var(--motion-scale, 1));    /* desktop sheet open */
--dur-sheet-close: calc(180ms * var(--motion-scale, 1));   /* desktop sheet close */
--dur-menu-open: calc(160ms * var(--motion-scale, 1));     /* email popover open */
--dur-menu-close: calc(120ms * var(--motion-scale, 1));    /* email popover close */
--dur-tooltip-open: calc(125ms * var(--motion-scale, 1));  /* contribution tooltip open */
--dur-tooltip-close: calc(100ms * var(--motion-scale, 1)); /* contribution tooltip close */
--stagger: 40ms;             /* per item, max 4 items */
```

Adaptive refresh-rate tiers (`script.js` samples 22 consecutive `rAF` deltas after first paint, filters `<2ms` / `>50ms` outliers, takes a trimmed median dropping lowest/highest ~20%, sets `data-hz`, `data-hz-tier`, `--motion-scale`, and `window.__displayHz`, and stops `rAF` once measured; skipped under `prefers-reduced-motion`; re-samples on debounced `resize` `500ms`, `dppx` change, or returning visible if incomplete):

| Tier | Measured Hz | `--motion-scale` | `--ease` / degradation |
|---|---|---|---|
| `low` (`30`) | `<= 48` | `0.80` | Disables `.ambient-field` breathing; drops `backdrop-filter` to semi-opaque fallbacks |
| `60` | `<= 70` | `0.94` | Default `--ease` (`cubic-bezier(0.22, 1, 0.36, 1)`) |
| `90` | `<= 105` | `1.00` | Default `--ease` |
| `120` | `<= 134` | `1.06` | `cubic-bezier(0.18, 1, 0.32, 1)` |
| `144` | `<= 190` | `1.10` | `cubic-bezier(0.16, 1, 0.30, 1)` |
| `240` | `> 190` | `1.14` | `cubic-bezier(0.15, 1, 0.28, 1)` |

WAAPI durations (`600ms` theme reveal, `160ms` button `stepSheet`) multiply by `getMotionScale()`.

Rule: no raw `ease` keywords in components. Use motion tokens (intentional choreography exceptions like the hero load wave and mobile sheet durations are documented in `DESIGN.md`).

## 2. Known fixes in the current code

- [x] `a`, `.nav-link`, `.theme-toggle`, `.contact-link` use `0.2s ease`. `.row` uses `transform 0.2s ease`. DESIGN.md says one easing. Replace with `var(--dur-hover) var(--ease)`.
- [x] `.reveal` starts at `opacity: 0` with no JS guard. If JS fails, content is invisible. Add `<html class="js">` in the head init script and scope: `.js .reveal { opacity: 0; transform: translateY(8px); }`.
- [x] Hover rules fire on touch and stick. Wrap all `:hover` rules strictly in `@media (hover: hover) and (pointer: fine) { ... }`.
- [x] `.theme-toggle` light/dark morph duplicated raw `ms` values and used `--ease-theme`. Unified onto `--ease` and custom properties (`--toggle-*`, durations derived from `--dur-theme`).
- [x] Avatar pops in when the image loads. Fade `opacity` 0 to 1 on `load`.
- [x] `.contrib.is-visible` replayed the diagonal wave on legend unhover. Moved delay to one-shot `.contrib.is-entering`.
- [x] `.email-menu` and `.contrib-tooltip` used symmetric durations and animated keyboard/warm transitions. Switched to asymmetric token durations plus `.email-menu.is-instant` and `.contrib-tooltip[data-instant]` / `.is-below`.

## 3. Smooth things to implement (in priority order)

1. **Press feedback.** `.theme-toggle:active { transform: scale(0.95); }`, `.connect-link:active { scale: 0.95; }`, `.back-to-top:active { scale: 0.96; }`, `.topbar-name:active { transform: scale(0.98); }` at `--dur-press`. Same for nav/row links (`translateY(1px)`). Instant response is most of what "fluid" feels like.
2. **Staggered reveal, capped.** Set `style="--i:n"` per element in a section with organic decelerating delays derived from `--stagger`, max 4 items. Beyond that, no delay.
3. **Sliding nav marker.** One 4px accent dot (`transform: translateX`, `var(--dur-hover) cubic-bezier(0.77, 0, 0.175, 1)`) centered below the active nav number. Numbers keep `--color-secondary` (hover shifts to accent); the dot snaps on load, resize, and font load, glides on scroll, and locks to a clicked link until `scrollend` (with timeout fallback). Uses transform only.
4. **Interruptible by default.** Use transitions, not keyframes, for hover and press, so reversing mid-motion eases back instead of snapping.
5. **Font loading without shift.** Preload Newsreader 400/500, Newsreader italic, and JetBrains Mono, with metric-matched fallback `@font-face` rules (`size-adjust` / `ascent-override`) so swap does not move the layout.
6. **Scroll feel.** Native only: `scroll-behavior: smooth`, `scroll-margin-top`, `overscroll-behavior-y: none` on `html.is-sheet-open`. No scroll-hijack libraries.
7. **Bento pointer spotlight.** Non-inheriting `@property --mx`/`--my` (`<length-percentage>`) drive a `320px`, `9%` accent radial sheen on `.bento-media::before` via frame-rate-independent exponential lerp (`alpha = 1 - Math.exp(-18 * dtSec)`, `dtSec` clamped `0..0.05`). Snaps on first `pointerenter` (no fly-in from `0,0`) and stops `rAF` automatically once within `0.25px` of target (zero idle CPU). Off on touch and reduced motion.
8. **Backhand-subtle hover restraint.** Keep fine-pointer lifts whisper-quiet: bento media `translateY(-1px)` + image `scale(1.008)`, Minor/Proof rows `translateX(1.5px)`, button/link arrows `1.5px`, theme toggle `scale(1.04)`, and zero vertical jump on masthead Connect icons (tactile feedback lives on `:active { scale: 0.95; }`).
9. **Reveal on route change** (later, when more pages exist): View Transitions for navigation, same 300ms and `--ease`.

## 4. Frequency gate

Animate in proportion to how rarely it happens. Theme switch: rare, so 600ms and dramatic. Hover and nav change: constant, so subtle and under 200ms. Never animate anything the user triggers repeatedly beyond 200ms.

## 5. Performance rules

- Animate only `transform`, `opacity`, `clip-path`. Color may transition for hover/active only (never animate `box-shadow`).
- Register animated custom properties with `@property { inherits: false; }` (e.g., `--mx`, `--my`) to avoid per-frame descendant style recalc.
- `backdrop-filter` is limited to `.topbar::before` (`12px` masked progressive blur) and `.project-sheet-backdrop` (`4px`), with opaque `--color-bg` fallbacks under `prefers-reduced-transparency: reduce` and `prefers-contrast: more`, and semi-opaque fallbacks under `:root[data-hz-tier="low"]`.
- `will-change` only during an active animation, removed after. Never permanent.
- No `transition: all`.
- Layout-shifting properties (`width`, `height`, `top`, `margin`) are never animated.
- Keyboard-initiated actions (skip-link, `:focus-visible`, email menu `ArrowDown`/`Escape`) never animate or shift position.

## 6. Reduced motion

`prefers-reduced-motion: reduce`: no movement, no stagger, no magnetic drift. Opacity-only or instant.

## 7. Ban list (review checklist)

- Hover scale on everything
- Bounce / overshoot easing
- Stagger over 4 items or over 50ms per step
- Looping or pulsing indicators
- Parallax, cursor trails, scroll hijacking
- Durations over 300ms outside the theme switch
- Different easing curves in different components

Exemptions (per DESIGN.md): the hero load entrance (115ms max delay, finishes in 395ms), the GitHub contribution heatmap's one-shot diagonal opacity wave (`.contrib.is-entering`, 8ms step across the grid), and the subliminal 14s dark-mode `.ambient-field` opacity-only breathing cycle (`opacity: 0.80 ↔ 1`, no `scale`, disabled in light mode, low-Hz tier, and reduced motion).

## 8. Review pass (run before every commit that touches motion)

1. Grep for `ease`, `ease-in`, `ease-out`, `transition: all`, raw `ms`/`s` values outside tokens.
2. Toggle OS reduced motion and click everything.
3. Throttle CPU 4x in DevTools and switch the theme.
4. Tab through with keyboard and check focus rings still animate cleanly.
5. Test on a touch device for sticky hover.