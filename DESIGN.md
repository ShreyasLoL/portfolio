# Identity

**Name:** Shreyas
**Title:** Reverse Engineer | CSE
**Page title:** Shreyas | Portfolio (exact, do not rewrite)
**Tone:** Dry, concrete, no adjectives about myself, quiet confidence with no ego, minimal and uncluttered.

---

# Copy (exact, do not rewrite)

**Statement** *(italic)*: "I read systems the way I read people: for what they're not saying." Line breaks are fixed to its meaning across three block lines: "I read systems the way" / "I read people:" / "for what they're not saying."

**Sections:** Work, Proof. Section numbers are generated from order. Writeups is a commented-out section and navigation link after Proof; enabling both inserts it as 03.

---

# Color tokens

CSS variables only, never hard-coded in components.

| Token | Light | Dark |
|---|---|---|
| `--color-bg` | `#F5F4F1` | `#0A0A0B` |
| `--color-divider` | `#E0DFDA` | `#1D1B1C` |
| `--color-secondary` | `#605C59` | `#8F8A87` |
| `--color-text` | `#111110` | `#F0ECE8` |
| `--color-accent` | `#8C154B` | `#D6337C` |

Accent is used for hover, the active navigation dot, active work tabs, the theme toggle focus indicator, and `::selection`. Default to system preference via `prefers-color-scheme`, with a persisted toggle. `color-scheme` follows the active theme so scrollbars, form controls, and overscroll match.

**Known exceptions (hex outside CSS variables):** the three `<meta name="theme-color">` values in `index.html`, which mirror `--color-bg` for light and dark (used by the theme initialization script for browser chrome), the scoped GitHub contribution green ramp (`--cg-l0..l4`, `--cg-cell-border`) inside `.contrib` in `styles.css`, and the dark-mode-only viewport-fixed `.ambient-field` **isoluminant top-left Corner Veil** canvas (single-canvas 2-step domain-warped TPDF-dithered burgundy fumes anchored at `0% 0%`, shifting hue across midnight plum-garnet, aged claret burgundy, and smoked oxblood-ember within `Δluma ≤ 0.6` of `#0A0A0B` and capped strictly inside `R 0–26`, `G 0–12`, `B 0–18`).

---

# Typography

Newsreader for all text; Newsreader italic only for the statement. JetBrains Mono for metadata and small labels. Hero name: Newsreader 500, `clamp(32px, 4.5vw, 42px)`, `-0.02em` letter spacing. Hero quote: Newsreader italic 400, `clamp(18px, 2.1vw, 22px)`. Hero title: JetBrains Mono 400, `--size-meta` (`13px`), `color-mix(in srgb, var(--color-text) 74%, var(--color-bg))`, `0.08em` letter spacing. Serif section/card titles (`20px`): `-0.01em` letter spacing; `.work-title` (`30px`): `-0.015em`. Body: 16px. Metadata: 13px (`font-variant-numeric: tabular-nums` on `.contrib-total`, `.project-sheet-index`, `.bento-slot-tag`, `.minor-meta`, `.bento-meta`, `.proof-meta`, `.proof-prs`, and `.hero-time`). Weights: 400 and 500 only.

**Loading:** self-hosted woff2, Latin subset, in `assets/fonts/` (Newsreader roman variable 400–500, Newsreader italic 400, JetBrains Mono 400). Above-the-fold faces are preloaded. `font-display: swap` with metric-matched local fallbacks (Times New Roman / Courier New) so the swap does not shift layout.

**Wrapping:** `text-wrap: balance` on the name and statement; `text-wrap: pretty` on body text. Never on mono metadata or navigation.

---

# Spacing

8px base. Steps: 8 / 16 / 24 / 48 / 96. Use the existing steps for spacing. Sections are 96px apart on desktop and 64px apart on mobile.

---

# Layout

One page with a centered, left-aligned content column, `--width-column: 880px`. Side margins remain empty. No sidebar. The fixed top bar is `calc(var(--height-topbar) + env(safe-area-inset-top, 0px))` (`--height-topbar: 80px`, `padding-top: env(safe-area-inset-top, 0px)`), with a 3-column `1fr auto 1fr` layout: small name link at left, navigation centered in the viewport, and space for the fixed top-right theme toggle. Navigation links remain visible and interactive from `y = 0` as concise numbered labels (`01 Work`, `02 Proof`) with a 44px minimum hit height. When scrolled (`html.is-scrolled`, `scrollY > 12`), a seamless feathered progressive-blur scrim (`.topbar::before`, extending `48px` below `--height-topbar` with `backdrop-filter: blur(12px)`, a multi-stop vertical `mask-image`, and a soft vertical gradient — `rgba(10, 10, 11, 0.64) → 0.36 → 0` in dark mode) fades in with no bottom hairline or vertical side borders; under `prefers-reduced-transparency: reduce` or `prefers-contrast: more`, both `.topbar::before` and `.project-sheet-backdrop` fall back to opaque `--color-bg` with `backdrop-filter: none`. The small top-bar name (`20px`) stays hidden at `y = 0` (to avoid duplicating the masthead `<h1>`) and fades in with a subtle `-4px → 0` glide once `#hero-name` scrolls above the topbar (`html.is-past-hero`) or receives keyboard focus. In dark mode only, a viewport-fixed one-time-rendered `.ambient-field` `<canvas>` (`position: fixed; inset: 0;`) handles the entire background seamlessly with zero CSS overlay: a uniform `#0A0A0B` obsidian base holds across the entire viewport while an elliptical **isoluminant top-left Corner Veil** (`d = Math.hypot(ux * 1.18, uy * 1.55)`) gently tints the upper-left corner with 2-step domain-warped, TPDF-dithered wine-smoke hues (`Δluma ≤ 0.6` from `#0A0A0B`'s `10.07`) and dissolves smoothly with zero vertical seam or implied flank corridor. `.content-column` stays transparent at all widths so zero vertical seams or Mach bands can appear. The toggle stays fixed at the top-right, 24px from the right edge and vertically centered in the bar below `env(safe-area-inset-top, 0px)`, with pointer events enabled. A compact left-aligned editorial masthead (`<header id="top" class="hero">`) sits at the top of `.content-column` (`padding-top: calc(var(--height-topbar) + env(safe-area-inset-top, 0px) + 20px)` on desktop, `+ 12px` on mobile), pairing the circular 64px avatar (`56px` on mobile) next to `<h1>Shreyas</h1>` and title, followed by the italic 3-line statement, three quiet SVG connect buttons, and a `Bengaluru` location pin with a live 12-hour AM/PM IST clock flush with the left edge (stacking cleanly onto its own row without the vertical divider below `480px`). `01 Work` and the top row of the 2×2 bento grid sit immediately visible above the fold at full opacity (`opacity: 1`). Tall sections remain freely scrollable. Without JavaScript, content and topbar brand link remain visible and the empty clock slot collapses with no trailing separator. Work and Proof appear in that order as 01 and 02. `404.html` mirrors the same `viewport-fit=cover` meta, `#0A0A0B` dark `theme-color` token, `.ambient-field` dark veil, and `.site-main` / `.content-column.page-404` vertically centered layout shell (with no topbar padding or double rule around the return link).

The document scrollbar is hidden while wheel, touch, keyboard, and anchor scrolling remain available.

**Theme toggle:** fixed top-right of the viewport (24px right offset; vertically centered in the 80px top bar), 44px hit area, always visible, icon-only, no background or border. Hover scales the icon slightly and shifts it to the accent color. Circular reveal originates from the toggle's actual center. Theme init and View Transition behavior remain unchanged.

---

# Sections

Work displays four major project slots in a self-contained `2×2` bento grid (`.work-bento`, collapsing to `1fr` below `720px`): TeneT (live black-hole screenshot with dark-mode inset vignette), Basalt (live monochrome price-time matching book specimen with `ui in progress` pill, hover/sheet-open depth bars, and dark-mode bone-tinted bid labels for AA contrast), This site (live miniature topbar, italic statement, and 5-token palette swatch strip with gliding dot and stronger outline on the first `--color-bg` swatch), and one redacted fourth slot (dashed plate with staggered bars and `in progress` clip-path reveal). Each active card pairs a `16:9` `6px`-radius visual frame (with fine-pointer radial spotlight sheen via non-inheriting `@property --mx`/`--my`, subtle hover scale, and border tint) with a title/external GitHub link, `Details →` button, crisp one-line summary, and `stack · year` metadata at full `--color-secondary` contrast. Clicking a card visual or `Details →` opens the `#project-sheet` monograph overlay (`01 / 03`, `16 / 8.5` media capped at `360px` on desktop so the entire sheet and hint fit cleanly inside `1440×900`, links, full writeup, `←`/`→` wrapping navigation, `Esc`/backdrop close, strict focus trap, bottom-sheet styling on mobile with `.project-sheet-hint` hidden on coarse pointers and `≤720px`, and `#tenet`/`#basalt`/`#this-site` URL hash deep-linking). Each active card carries a `data-repo` hook, and `highlightRepo(repo)` is a no-op.

Each section heading (`01 Work`, `Minor`, `02 Proof`) renders as a flex row with a right-extending architectural hairline (`::after` fading smoothly to the column edge, replacing standalone section top borders so no double rules appear). Below the bento grid and before the contribution graph, a `Minor` projects list uses the `.section-label` styling without a section counter prefix (`margin-top: 64px` desktop, `48px` mobile) and holds three curated public non-fork GitHub repositories (`2DGraphicsEditor`, `ZeroWaste`, `BuildTrack` at `ShreyasLoL/ConstructionManagement`) separated by bottom 1px hairlines (`--color-divider`; `rgba(255, 255, 255, 0.07)` in dark mode) with 16px vertical padding. Each row pairs a left-aligned `.minor-copy` stack (`.minor-title` plus a 1-line 14px serif `.minor-desc` subtitle) with right-aligned, non-wrapping `stack · year` metadata (`.minor-meta`, `--size-meta`, `--color-secondary`, `gap: 16px`), stacking title/description above metadata on mobile (`≤720px`, `gap: 4px`). When a row has a URL, the whole row renders as an external anchor (`target="_blank" rel="noopener noreferrer"`) with a trailing `↗`; without a URL, it renders plain with no arrow. Fine-pointer hover shifts the row `1.5px`, brightens its bottom hairline, and sets the title to `--color-accent`; keyboard focus keeps row position static with the crisp `2px` `--color-accent` outline and accented title. The label and rows enter with staggered `.reveal` fade-ups and respect `prefers-reduced-motion`.

The GitHub contribution renderer sits at the end of Work in a 6px-radius `--color-divider` frame (`padding: 16px 20px 14px` on desktop, `12px 14px` on mobile) styled after GitHub's native contribution graph with a shared `--cg-surface` tint on both `.contrib-frame` and sticky weekday labels: `N contributions in the last year` sits above the frame, and `@ShreyasLoL ↗` plus the `Less [5 swatches] More` filter legend sit inside at the bottom (with expanded tap targets under `@media (pointer: coarse)`). It loads live data from `https://github-contributions-api.jogruber.de/v4/ShreyasLoL?y=last` (30-minute `sessionStorage` cache, `3.5s` timeout) and silently falls back to the refreshed `data/contributions.json` snapshot (kept fresh daily by `.github/workflows/update-contributions.yml`). Before loading, the grid reserves its full dimensions to avoid layout shift. Cells use refined GitHub green levels (`--cg-l0..l4` anchored to warm-neutral obsidian `#151416` in dark mode and `#E3E2DD` on paper, with a subtle `--cg-cell-border` inset hairline), a one-shot diagonal opacity entrance wave (`.contrib.is-entering`, cleared so legend unhover never replays it), keyboard navigation, calm per-cell hover outline (`--color-text`, zero whole-grid dimming), a `date · N contributions` tooltip readout, and a softened `1px` inset today marker.

Proof uses two unboxed rows with no empty placeholders. The understated `OpenPrinting` row (`upstream · C · 2026 · cups & cups-filters`) summarizes patched edge-case C bugs upstream in CUPS (`mime_load_types()`, `cups-deviced`, `cups-driverd` buffer underflows and an uninitialized log buffer in `set_printer_defaults()`), link maintenance in `cups-filters`, and two scheduler fixes in review (`add_job()` leak, `cupsdStartProcess()` pipe cleanup). Its quiet mono `.proof-prs` line carries dimmed `.proof-prs-label` tags (`merged:` and `in review:`) linking to 5 merged PRs (`cups#1941`, `cups#1926`, `cups#1920`, `cups#1914`, `cups-filters#896`) and a non-wrapping `.proof-pr-group` (`in review: #1956 · #1975`). On desktop (`≥721px`), `·` separators sit between PR links; on mobile (`≤720px`), outer dots hide in favor of clean `column-gap` so wrapped lines never dangle a dot or orphan `in review:`. The `CyberX` row shows the supplied `2026 · RNSIT` details, placeholder metadata, and `[redacted]` for the withheld result. Fine-pointer row hover shifts `1.5px`; keyboard focus stays static with crisp outlines; PR link hover shifts to `--color-accent` on fine pointers only.

The three left-aligned inline SVG contact links (GitHub, LinkedIn, Email) live once in the masthead as `40px × 40px` framed buttons (`border-radius: 8px`, subtle dark top specular rim, `18px` 2px-stroke icons, expanded to `44px` hit area via `::after` on `pointer: coarse`) spaced by `10px`, flush with the masthead left edge. Icons use the mid ink tier (`color-mix(in srgb, var(--color-text) 74%, var(--color-bg))`), shift to `--color-accent` with a tinted border/fill (zero vertical lift) on fine-pointer hover, and depress `scale: 0.95` on `:active`. Each link carries an `aria-label` (`GitHub`, `LinkedIn`, `Email`) with no tooltip; clicking Email opens a concentric trigger-origin client picker popover (`padding: 4px; border-radius: 10px`, `6px` items at `44px` height on coarse pointers, viewport-clamped on narrow screens) offering `Gmail`, `Outlook`, `Default mail app`, and `Copy email`, driven from a single `data-email="shreyasisutrave.06@gmail.com"` attribute. A height-matched `Bengaluru` location indicator (subtle left divider, 16px pin SVG, mono label, and a quiet minute-aligned live 12-hour AM/PM IST clock formatted via `Intl.DateTimeFormat` for `Asia/Kolkata` with `tabular-nums`, hidden when empty and paused while `document.hidden`) sits directly beside the three buttons in the same row. Below Proof, a borderless `<footer class="site-footer">` holds a single elevated `↑ back to top` button (`margin-top: var(--space-4)`).

Social sharing metadata in `<head>` pairs a self-hosted `1200×630` `assets/og.png` Open Graph card (matching the obsidian `#0A0A0B` base, burgundy corner veil, self-hosted fonts, avatar, statement, and Deep Orchid dot accent) with `og:image:width`/`height`/`alt` and Twitter `summary_large_image` tags.

---

# Motion

Motion tokens in `:root` govern all timing, each duration scaled by `--motion-scale` (`calc(... * var(--motion-scale, 1))`, default `1`): `--ease: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-theme: cubic-bezier(0.37, 0, 0.63, 1)` (ambient breathing only), `--ease-sheet: cubic-bezier(0.32, 0.72, 0, 1)`, `--dur-press: calc(120ms * var(--motion-scale, 1))`, `--dur-hover: calc(200ms * var(--motion-scale, 1))`, `--dur-reveal: calc(300ms * var(--motion-scale, 1))`, `--dur-theme: calc(600ms * var(--motion-scale, 1))`, `--dur-sheet-open: calc(320ms * var(--motion-scale, 1))`, `--dur-sheet-close: calc(180ms * var(--motion-scale, 1))`, `--dur-menu-open: calc(160ms * var(--motion-scale, 1))`, `--dur-menu-close: calc(120ms * var(--motion-scale, 1))`, `--dur-tooltip-open: calc(125ms * var(--motion-scale, 1))`, `--dur-tooltip-close: calc(100ms * var(--motion-scale, 1))`, and `--stagger: 40ms`. A passive display-cadence detector in `script.js` samples 22 consecutive `rAF` deltas after first paint (filtering `<2ms` / `>50ms` outliers, trimmed median dropping the lowest/highest ~20%), snaps to refresh-rate tiers (`30` `low`/`0.80`, `60`/`0.94`, `90`/`1.00`, `120`/`1.06`, `144`/`1.10`, `240`/`1.14`), writes `data-hz`, `data-hz-tier`, `--motion-scale`, and `window.__displayHz`, and stops `rAF` completely once measured (zero idle CPU; re-samples on debounced `resize` or `dppx` change, skipped under `prefers-reduced-motion`). High-Hz optical easing tightens `--ease` on `:root[data-hz-tier]` (`120`: `cubic-bezier(0.18, 1, 0.32, 1)`, `144`: `cubic-bezier(0.16, 1, 0.30, 1)`, `240`: `cubic-bezier(0.15, 1, 0.28, 1)`). On `:root[data-hz-tier="low"]`, `.ambient-field` stops breathing (`animation: none; opacity: 1;`) and `.topbar::before` / `.project-sheet-backdrop` drop `backdrop-filter` to clean semi-opaque fallbacks (`rgba(10, 10, 11, 0.92)` dark / `color-mix(in srgb, var(--color-bg) 94%, transparent)` light). WAAPI durations (`600ms` theme reveal, `160ms` button `stepSheet`) scale by `getMotionScale()`.

On load at `scrollY === 0`, the masthead enters as a non-uniform lead-to-support wave (identity `10px / 360ms / 0ms`, quote `8px / 320ms / 65ms`, framed actions `5px / 280ms / 115ms`; skipped if loaded mid-scroll). In dark mode only, the viewport-fixed `.ambient-field` corner veil runs a subliminal opacity-only breathing cycle (`@keyframes ambient-breathe`, `14s var(--ease-theme) infinite alternate`, `opacity: 0.80 ↔ 1`, no `scale`), disabled in light mode, on low-Hz displays, and under `prefers-reduced-motion: reduce`. Active bento media frames use non-inheriting `@property --mx`/`--my` (`<length-percentage>`) for pointer-tracked radial spotlight sheen (`320px circle`, `9%` accent mix) driven by a frame-rate-independent exponential lerp (`alpha = 1 - Math.exp(-18 * dtSec)`, `dtSec` clamped `0..0.05`, snapping on `pointerenter` and stopping `rAF` within `0.25px` of target for zero idle CPU) and provide tactile `scale: 0.988` press feedback on `:active`, independent of their restrained fine-pointer hover lift (`translateY(-1px)`, softer specular rim/shadow, `scale(1.008)` image zoom, no `box-shadow` transition). All hover elevation stays whisper-subtle: `1.5px` row shift on Minor/Proof, `1.5px` arrow/external nudges on buttons/links, `scale(1.04)` on the theme toggle, and zero vertical jump on masthead Connect icons. The `.project-sheet` dialog scales cleanly on desktop with unified `--ease-sheet` (`--dur-sheet-open` / `--dur-sheet-close`), slides from the bottom edge on mobile (`translate3d(0, 100%, 0) → 0`, `360ms` open / `240ms` close), and locks background overscroll via `overscroll-behavior-y: none` on `html.is-sheet-open`. Stepping between projects with the sheet buttons uses a subtle directional cross-slide; keyboard-initiated actions (skip-link, sheet arrow stepping if instant, email menu `ArrowDown`/`Escape` via `.is-instant`, and warm tooltip switches via `[data-instant]`) suppress transitions. The `.email-menu` popover opens asymmetrically (`160ms` enter / `120ms` exit, scaled by `--motion-scale`, `--ease`); `.contrib-tooltip` uses `125ms` enter / `100ms` exit (scaled by `--motion-scale`, `--ease`) and flips its initial offset to `-3px` when placed below a cell (`.is-below`). On scroll, `html.is-scrolled` (`scrollY > 12`) fades in `.topbar::before`'s feathered `backdrop-filter: blur(12px)` scrim over `--dur-reveal`, and `html.is-past-hero` glides `.topbar-name` in over `--dur-hover` (`-4px → 0`).

The Minor list and Proof enter via staggered `.reveal` fade-ups (8px over `--dur-reveal`, organic decelerating delays capped at 4 items per group), scoped behind `html.js` (removed if `script.js` fails to load) so content stays visible without JavaScript. Interactive controls provide interruptible `:active` press feedback over `--dur-press` (`scale(0.95)` on the theme toggle and Connect icon links; `scale(0.96)` on `.back-to-top`; `scale(0.98)` on `.topbar-name`; `translateY(1px)` on nav, links, and linked Minor rows). All `:hover` states are strictly gated on `@media (hover: hover) and (pointer: fine)`. Keyboard `:focus-visible` states never shift element positions; they rely on the global `2px` `--color-accent` outline.

The active section in the numbered navigation follows section entry and sets `aria-current="location"` on the active link. Numbers keep `--color-secondary` whether active or not (shifting to `--color-accent` on hover); a single 4px `--color-accent` dot centered below the active number (`transform: translateX`, `var(--dur-hover) cubic-bezier(0.77, 0, 0.175, 1)`) indicates the active section, snapping on load, resize, and font load, gliding on scroll, and locking to the clicked target until smooth scroll completes (`scrollend` with timeout fallback). Without JavaScript, the dot is omitted. Rows, `.site-specimen-dot` (`--dur-hover`), `.lob-bar` (animating both on fine-pointer hover and `.project-sheet.is-open` across touch and desktop), contribution cells (`.contrib.is-entering` one-shot wave; `0s` delay once `.is-visible` alone so legend unhover never replays), and the redacted reveal use `--ease`. Theme changes retain the directional circular reveal and sun/moon icon morph unified onto `--ease` (with durations derived from `--dur-theme`), accompanied by the self-hosted `button-sounds` multi-sampled `synth-on` (to light) and `synth-off` (to dark) press/release audio sprites; the toggle's hover scale (`--dur-hover`) and icon rotation use separate transform properties so they do not interfere. Progressive blur (`backdrop-filter: blur(12px)` on `.topbar::before`, `blur(4px)` on `.project-sheet-backdrop`) is used only on fixed chrome/backdrop surfaces and falls back to opaque `--color-bg` under `prefers-reduced-transparency: reduce` and `prefers-contrast: more` (and semi-opaque surfaces on `:root[data-hz-tier="low"]`). Under `prefers-reduced-motion`, transitions, press/hover transforms (including `.hero-actions .connect-link:active` and static `.lob-bar`), ambient breathing, and entrance motion are disabled, and anchor scrolling is instant. Motion, when enabled, uses compositor-friendly `transform`, `opacity`, and `clip-path` only; layout properties and `box-shadow` are not animated. Color may transition for hover/active only.

---

# Design choices

- **Type:** Newsreader + JetBrains Mono. Serif for voice, mono for metadata.
- **Light background:** paper and ink, high contrast.
- **Accent:** deep orchid (`#8C154B`) on paper and luminous deep orchid (`#D6337C`) paired with warm bone-titanium ink on a borderless `#0A0A0B` dark stage melting into burgundy fumes, used sparingly.
- **Toggle:** icon-only sun/moon morph, placed at the fixed top-right.
- **Avatar:** small, circular, full color. It reads as a person, not a decoration.
- **Favicon:** the avatar, square.
- **Theme direction:** light radiates from the toggle and dark collapses back into it. The asymmetry is intentional.
- **Work/Proof:** no cards; major project details live in a restrained tab panel, minor projects and proof live in rows.
- **Contribution graph:** refined GitHub green ramp on warm-neutral empty cells, live-fetched with a dated snapshot fallback.

---

# Do not add

Skill bars, tech-stack lists, testimonials, emojis, stock icons, extra sections or pages, or copy not provided in DESIGN.md. Exception: only the three functional inline SVG link icons (GitHub, LinkedIn, Email) in Connect are allowed. Do not implement the maximalist form; it is parked in `docs/MAXIMAL.md`.

---

# Open items

- Replace the remaining `TeneT`, `Basalt`, and `CyberX` metadata placeholders (`Minor` and `Proof` placeholders are completed). See `PLACEHOLDERS.md`.
- First Writeup entry
- Domain and hosting (and update `og:image` / `twitter:image` to an absolute production URL)
- Keep the dated GitHub contribution snapshot (`data/contributions.json`) fresh via workflow as needed.

---

# Working rules for AI agents

Read DESIGN.md before making any change. Do not introduce colors, fonts, sizes, or spacing outside these tokens. If a requested change alters a design decision, update the relevant section of DESIGN.md in the same change. There is no decisions log; this file always describes the current state.
