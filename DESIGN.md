# Task Force Bruno — Design System (`DESIGN.md`)

## 1. Product & Surface Context
- **Product:** Wildcat Welfare Portal (Task Force Bruno — Cebu Institute of Technology – University, Medical-Dental Clinic).
- **Mode:** **Operate** (authenticated community & clinical operations portal: sighting triage, collar QR passports, RA 9482 veterinary logs, interactive campus map, adoption queue, supply inventory).
- **Brand Adjectives:** Grounded, clinical, warm-institutional, legible, trustworthy.
- **Aesthetic Direction:** **Crisp Civic-Editorial Utility** — matte architectural surfaces, 1px hairline borders, restrained CIT-U crimson & burnished brass accents, zero decorative wallpaper, zero rainbow-card noise.
- **Signature Move:** Clean architectural framing anchored by real institutional artifacts (the CIT-U crest, the interactive isometric campus locator, and editorial pet passports), stripping away decorative watermarks, thick accent racing stripes, and duplicate chrome.

---

## 2. Typography
| Role | Typeface | Weight(s) | Usage |
|---|---|---|---|
| **UI & Body** | `DM Sans` | 400, 500, 600, 700 | Navigation, headings, forms, buttons, tables, feed prose (`14px`–`15px` base, `1.5–1.6` line-height). |
| **Editorial Accent** | `Fraunces` | 600, 700 | Institutional wordmark, public pet passport names, and primary auth titles only. Never in buttons, labels, or tables. |
| **Technical / Data** | `JetBrains Mono` | 500, 600 | Tag IDs (`PET-001`), student/employee IDs (`22-1234-567`), vaccine batch lots, clinic hotlines. |

- **Numerals:** `font-variant-numeric: tabular-nums` on all KPI counters, table numbers, dates, and stock counts.
- **No Slop Tells:** No ALL-CAPS tracked-out eyebrows above every heading; no two-tone colored single words inside headlines; no sub-11px text; interactive controls at `13px–14px` minimum.

---

## 3. Color Palette (60–30–10 Discipline)
### Light Mode
| Token | Hex | Role |
|---|---|---|
| `--tfb-bg` | `#F7F6F3` | Matte warm alabaster canvas |
| `--tfb-surface` | `#FFFFFF` | Primary elevated card / table surface |
| `--tfb-surface-subtle` | `#F1EFEA` | Recessed input, segmented control, table header |
| `--tfb-border` | `#E5E1D8` | Crisp 1px architectural hairline |
| `--tfb-ink` | `#18181B` | Primary text |
| `--tfb-ink-muted` | `#57534E` | Secondary / supporting text (AA >= 4.5:1) |
| `--tfb-brand` | `#6B0F1A` | CIT-U institutional crimson (primary CTA, active state) |
| `--tfb-brand-hover` | `#520B13` | Crimson hover/active |
| `--tfb-brass` | `#A67C1E` | Restrained burnished brass on light surfaces (`#D4AF37` on dark maroon) |
| `--tfb-success` | `#15803D` | Verified vaccination / cleared status |
| `--tfb-warning` | `#B45309` | Pending review / booster due |
| `--tfb-danger` | `#BE123C` | Active RA 9482 quarantine / urgent rescue alert |

### Dark Mode (Designed Elevation via Lightness, Not Inversion)
| Token | Hex | Role |
|---|---|---|
| `--tfb-bg` | `#0E0E11` | Neutral obsidian canvas |
| `--tfb-surface` | `#16161B` | Matte graphite card surface |
| `--tfb-surface-subtle` | `#1E1E24` | Recessed control / secondary panel |
| `--tfb-border` | `#272730` | Hairline border lighter than surface |
| `--tfb-ink` | `#F4F4F5` | Off-white primary text |
| `--tfb-ink-muted` | `#A1A1AA` | Neutral secondary text |
| `--tfb-brand` | `#991B2E` | Lifted crimson for dark-mode contrast |
| `--tfb-brass` | `#DFBE6F` | Warm desaturated gold accent |

---

## 4. Layout, Radius, Elevation & Craft Rules
- **Elevation declared once:** Hairline `1px` borders define containers (`border-[var(--tfb-border)]`). Never stack a wide diffuse drop shadow on top of a bordered card. Reserve shadows strictly for floating dialogs, popovers, and mobile drawers.
- **Border Radius:** Max two radii — `10px–12px` (`rounded-xl`) for cards/panels and `8px` (`rounded-lg`) for inputs/buttons. Reserve `rounded-full` for compact status pills and avatars. No `rounded-3xl` blob cards.
- **No Side-Tab / Thick Racing Stripes:** Eliminate `border-r-4 border-[#D4AF37]` on sidebars and `border-b-4 border-[#D4AF37]` on buttons.
- **No Nested Cards:** Avoid wrapping filter bars or secondary callouts in bordered cards inside other cards. Use horizontal dividers and spacing rhythm instead.
- **Mobile First:** Zero horizontal overflow at `375px`; full-width readable page titles (no truncation to `P..`); 44px minimum touch targets on mobile bars; card-list fallback for wide data tables below `md`.
- **Accessibility & Motion:** Visible `:focus-visible` ring, semantic landmarks and labels, `150ms–200ms` ease-out transitions on specific properties (never `transition-all` on layout), full `prefers-reduced-motion` support.
