# Identity

**Name:** Shreyas
**Title:** Reverse Engineer | CSE
**Page title:** Shreyas | Portfolio (exact, do not rewrite)
**Tone:** Dry, concrete, no adjectives about myself, quiet confidence with no ego, minimal and uncluttered.

---

# Copy (exact, do not rewrite)

**Statement** *(italic)*: "I read systems the way I read people: for what they're not saying." Line breaks are fixed to its meaning across three block lines: "I read systems the way" / "I read people:" / "for what they're not saying."

**Education metadata:** "B.Tech CSE-IoT · Cybersecurity · REVA University · 2029"

**Sections:** Work, Proof. Section numbers are generated from order. Writeups is a commented-out section and navigation link after Proof; enabling both inserts it as 03.

---

# Color tokens

CSS variables only, never hard-coded in components.

| Token | Light | Dark |
|---|---|---|
| `--color-bg` | `#F5F4F1` | `#08070A` |
| `--color-divider` | `#E0DFDA` | `#19171E` |
| `--color-secondary` | `#5E5D59` | `#8A8890` |
| `--color-text` | `#111110` | `#F0EFEC` |
| `--color-accent` | `#2F6F62` | `#5FB3A0` |

Accent is used for hover, the active navigation dot, active work tabs, the theme toggle focus indicator, and `::selection`. Default to system preference via `prefers-color-scheme`, with a persisted toggle. `color-scheme` follows the active theme so scrollbars, form controls, and overscroll match.

**Known exceptions (hex outside CSS variables):** the three `<meta name="theme-color">` values in `index.html`, which mirror `--color-bg` for light and dark (used by the theme initialization script for browser chrome), the scoped GitHub contribution green ramp (`--cg-l0..l4`, `--cg-cell-border`) inside `.contrib` in `styles.css`, and the dark-mode-only viewport-fixed `.ambient-field` dithered violet-to-black void (color-picker-level dark violet-purple base + ultra-dark flank whisper dissolving to `#000000`, capped strictly inside `R 0–8`, `G 0–4`, `B 0–13`).

---

# Typography

Newsreader for all text; Newsreader italic only for the statement. JetBrains Mono for metadata and small labels. Hero name: Newsreader 500, `--size-hero-name: clamp(44px, 7vw, 72px)`. Hero quote: Newsreader italic 400, `--size-hero-quote: clamp(18px, 2vw, 24px)`. Hero title: JetBrains Mono 400, `--size-hero-title: clamp(14px, 1.4vw, 16px)`, secondary color, 0.08em letter spacing. Body: 16px. Metadata: 13px. Weights: 400 and 500 only.

**Loading:** self-hosted woff2, Latin subset, in `assets/fonts/` (Newsreader roman variable 400–500, Newsreader italic 400, JetBrains Mono 400). Above-the-fold faces are preloaded. `font-display: swap` with metric-matched local fallbacks (Times New Roman / Courier New) so the swap does not shift layout.

**Wrapping:** `text-wrap: balance` on the name and statement; `text-wrap: pretty` on body text. Never on mono metadata or navigation.

---

# Spacing

8px base. Steps: 8 / 16 / 24 / 48 / 96. Use the existing steps for spacing. Sections are 96px apart on desktop and 64px apart on mobile.

---

# Layout

One page with a centered, left-aligned content column, `--width-column: 880px`. Side margins remain empty. No sidebar. The fixed top bar is `--height-topbar: 80px`, with a 3-column `1fr auto 1fr` layout: small name link at left, navigation centered in the viewport, and space for the fixed top-right theme toggle. Navigation links remain visible and interactive from `y = 0` with a 44px minimum hit height. A top-bar background layer and divider fade in when scrolled (`html.is-scrolled`, `scrollY > 12`); in dark mode, the background layer softens to `color-mix(in srgb, var(--color-bg) 84%, transparent)` with `backdrop-filter: blur(8px)` so it blends cleanly over `.ambient-field`. The small top-bar name (`20px`) stays hidden at `y = 0` (to avoid duplicating the masthead `<h1>`) and fades in once `#hero-name` scrolls above the topbar (`html.is-past-hero`) or receives keyboard focus. In dark mode only, a viewport-fixed one-time-rendered `.ambient-field` `<canvas>` (`position: fixed; inset: 0;`) retains an ultra-dark purple-to-black dithered outer void (`#040309` + domain-warped upper flank whisper dissolving to `#000000`) consistently across scroll with zero per-frame scroll or animation overhead. On desktop dark mode, `.content-column` acts as an infused center stage (`padding-inline: 32px`, exact `880px` inner width) whose top fades from `rgba(8, 7, 10, 0.88)` into solid `#08070A` by `360px`, framed by whisper-subtle feathered `1px` side hairlines (`rgba(255, 255, 255, 0.022 → 0.008)`). The toggle stays fixed at the top-right, 24px from the right edge and vertically centered in the bar, with pointer events enabled. A compact left-aligned editorial masthead (`<header id="top" class="hero">`) sits at the top of `.content-column` (`padding-top: calc(var(--height-topbar) + var(--space-3))`), pairing the circular 64px avatar (`56px` on mobile) next to `<h1>Shreyas</h1>`, title, and education line, followed by the italic 3-line statement and three quiet SVG connect icons flush with the left edge. `01 Work` and the top row of the 2×2 bento grid sit immediately visible above the fold at full opacity (`opacity: 1`). Tall sections remain freely scrollable. Without JavaScript, content and topbar brand link remain visible. Work and Proof appear in that order as 01 and 02.

The document scrollbar is hidden while wheel, touch, keyboard, and anchor scrolling remain available.

**Theme toggle:** fixed top-right of the viewport (24px right offset; vertically centered in the 80px top bar), 44px hit area, always visible, icon-only, no background or border. Hover scales the icon slightly and shifts it to the accent color. Circular reveal originates from the toggle's actual center. Theme init and View Transition behavior remain unchanged.

---

# Sections

Work displays four major project slots in a self-contained `2×2` bento grid (`.work-bento`, collapsing to `1fr` below `720px`): TeneT (live black-hole screenshot with dark-mode inset vignette), Basalt (live monochrome price-time matching book specimen with `ui in progress` pill and hover-reactive depth bars), This site (live miniature topbar, italic statement, and 5-token palette swatch strip with gliding dot), and one redacted fourth slot (dashed plate with staggered bars and `in progress` clip-path reveal). Each active card pairs a `16:9` `6px`-radius visual frame (with fine-pointer radial spotlight sheen and subtle hover scale/border tint) with a title/external GitHub link, `Details →` button, crisp one-line summary, and `stack · year` metadata. Clicking a card visual or `Details →` opens the `#project-sheet` monograph overlay (`01 / 03`, full visual, links, full writeup, `←`/`→` wrapping navigation, `Esc`/backdrop close, strict focus trap, bottom-sheet styling on mobile, and `#tenet`/`#basalt`/`#this-site` URL hash deep-linking). Each active card carries a `data-repo` hook, and `highlightRepo(repo)` is a no-op.

Below the tab panels and before the contribution graph, a `Minor` projects list uses the `.section-label` styling without a section counter prefix and holds three placeholder rows separated by 1px `--color-divider` rules with 16px vertical padding. Each row pairs a left-aligned title with right-aligned `stack · year` metadata (`--size-meta`, `--color-secondary`), stacking the title above metadata on mobile (`<720px`). When a row has a URL, the whole row renders as an external anchor (`target="_blank" rel="noopener noreferrer"`) with a trailing `↗`; without a URL, it renders plain with no arrow. Hover and keyboard focus shift the row 2px and set the title to `--color-accent`. The label and rows enter with staggered `.reveal` fade-ups and respect `prefers-reduced-motion`.

The GitHub contribution renderer sits at the end of Work in a 6px-radius `--color-divider` frame styled after GitHub's native contribution graph: `N contributions in the last year` sits above the frame, and `@ShreyasLoL ↗` plus the `Less [5 swatches] More` filter legend sit inside at the bottom. It loads live data from `https://github-contributions-api.jogruber.de/v4/ShreyasLoL?y=last` (30-minute `sessionStorage` cache, `3.5s` timeout) and silently falls back to `data/contributions.json` (kept fresh daily by `.github/workflows/update-contributions.yml`). Before loading, the grid reserves its full dimensions to avoid layout shift. Cells use authentic GitHub native green levels (`--cg-l0..l4` with a subtle `--cg-cell-border` inset hairline), a diagonal opacity entrance wave, keyboard navigation, calm per-cell hover outline (`--color-text`, zero whole-grid dimming), a `date · N contributions` tooltip readout, and an inset `--color-text` today marker.

Proof uses three unboxed rows. Two rows are placeholders; the CyberX row shows the supplied `2026 · RNSIT` details, placeholder metadata, and `[redacted]` for the withheld result. Row hover and keyboard focus shift 2px.

The three left-aligned inline SVG contact links (GitHub, LinkedIn, Email) live once in the masthead in a 24px viewBox matching the theme-toggle icon's 2px stroke with round caps and joins, each in a 44px hit area spaced by `--space-2` with the first item offset by `-10px` so the visible icon aligns flush with the masthead left edge. Icons use `--color-secondary`, shift to `--color-accent` and lift `translateY(-2px)` on hover (`@media (hover: hover)`) or `:focus-visible` over `--dur-hover`, and depress `scale: 0.94` on `:active` over `--dur-press`. Each link carries an `aria-label` (`GitHub`, `LinkedIn`, `Email`) with no tooltip; the email link points to `your-email@example.com` until replaced. Below Proof, a quiet `<footer class="site-footer">` holds a single `↑ back to top` button separated by a 1px `--color-divider` rule.

---

# Motion

Motion tokens in `:root` govern all timing: `--ease: cubic-bezier(0.22, 1, 0.36, 1)`, `--dur-press: 120ms`, `--dur-hover: 200ms`, `--dur-reveal: 300ms`, `--dur-theme: 600ms`, and `--stagger: 40ms`.

On load at `scrollY === 0`, the name, title, and statement fade up 8px over 300ms, staggered by 150ms (skipped if loaded mid-scroll). One passive scroll listener targets `--p` as `scrollY / snapDistance`, where `snapDistance` is cached from the Work section's top offset minus the top-bar height (capped to at most one viewport height and reachable scroll) and updated on resize and font load. The value eases toward its target with frame-rate-independent damping equivalent to 0.14 per 60Hz frame and stops within 0.001, snapping synchronously to its exact target on initial load, `scrollend`, `hashchange`, resize, and font load so anchor and hash landings rest at full opacity; reduced motion applies the target immediately. Progress is written only when changed, to `.hero`, `.topbar`, and Work's label, tablist, and panel wrapper (never `#work` itself). CSS disperses the sticky `.hero-content` name (opacity 1→0 over p 0.38–0.78, drift −24px over 0.20–0.78), title (0.44–0.84, −16px over 0.24–0.84), and quote (0.52–0.94, −8px over 0.28–0.94) using only opacity and transform, overlapping Work's entrance; `will-change` is scoped to `.hero.is-scrolling` only while the hero is mid-transition. The separate top-bar name and nav fade in over p 0.60–0.85; focus within the nav or on the top-bar name reveals them immediately. The solid top-bar background and divider fade in over 0.50–0.85. Work's label, tablist, and panel wrapper use `--w = clamp((p - 0.08) / 0.47, 0, 1)` for reversible opacity and upward translation. Under reduced motion, `.hero-content` is static, hero text and Work stay at full opacity with no scroll-linked drift or translation, and the top-bar name and nav switch opacity at p 0.5 with no transition.

The Minor list, Proof, and Connect enter via staggered `.reveal` fade-ups (8px over `--dur-reveal`, `--stagger` per item, capped at 4 items per section), scoped behind `html.js` (removed if `script.js` fails to load) so content stays visible without JavaScript. Interactive controls provide interruptible `:active` press feedback over `--dur-press` (`scale(0.94)` on the theme toggle and Connect icon links; `translateY(1px)` on nav, top-bar name, tabs, links, and linked Minor rows). All hover states are gated on `@media (hover: hover)`.

The active section in the numbered navigation follows section entry and sets `aria-current="location"` on the active link. Numbers keep `--color-secondary` whether active or not (shifting to `--color-accent` on hover); a single 4px `--color-accent` dot centered 6px below the active number (`transform: translateX`, `--dur-reveal`, `--ease`) indicates the active section, snapping on load, resize, and font load, gliding on scroll, and locking to the clicked target until smooth scroll completes (`scrollend` with timeout fallback). Without JavaScript, the dot is omitted. Tabs, rows, the contribution cells, and the redacted reveal use `--ease`. Theme changes retain the directional circular reveal and sun/moon icon morph over `--dur-theme` with `--ease`, accompanied by the self-hosted `button-sounds` multi-sampled `synth-on` (to light) and `synth-off` (to dark) press/release audio sprites; the toggle's hover scale (`--dur-hover`) and icon rotation (`--dur-theme`) use separate transform properties so they do not interfere. Under `prefers-reduced-motion`, transitions, press/hover transforms, scroll-linked transforms, and entrance motion are disabled, anchor scrolling is instant, and the top-bar name appears with opacity at p 0.5. No blur is used. Motion, when enabled, uses transform, opacity, and clip-path only; layout properties are not animated. Color may transition for hover/active only.

---

# Design choices

- **Type:** Newsreader + JetBrains Mono. Serif for voice, mono for metadata.
- **Light background:** paper and ink, high contrast.
- **Accent:** verdigris, used sparingly.
- **Toggle:** icon-only sun/moon morph, placed at the fixed top-right.
- **Avatar:** small, circular, full color. It reads as a person, not a decoration.
- **Favicon:** the avatar, square.
- **Theme direction:** light radiates from the toggle and dark collapses back into it. The asymmetry is intentional.
- **Work/Proof:** no cards; major project details live in a restrained tab panel, minor projects and proof live in rows.
- **Contribution graph:** monochrome, with opacity defining intensity and the source snapshot dated in the data file.

---

# Do not add

Skill bars, tech-stack lists, testimonials, emojis, stock icons, extra sections or pages, or copy not provided in DESIGN.md. Exception: only the three functional inline SVG link icons (GitHub, LinkedIn, Email) in Connect are allowed. Do not implement the maximalist form; it is parked in `docs/MAXIMAL.md`.

---

# Open items

- Replace the marked project and proof placeholders, add any real project URLs, and replace the placeholder email address. See `PLACEHOLDERS.md`.
- First Writeup entry
- Domain and hosting
- Open Graph image
- Refresh the dated GitHub contribution snapshot when needed.

---

# Working rules for AI agents

Read DESIGN.md before making any change. Do not introduce colors, fonts, sizes, or spacing outside these tokens. If a requested change alters a design decision, update the relevant section of DESIGN.md in the same change. There is no decisions log; this file always describes the current state.
