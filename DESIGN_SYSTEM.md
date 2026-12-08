# HACKUTSAV '27 — PERMANENT DESIGN SYSTEM & MASTER SPECIFICATION

> **INTERNAL PROJECT DOCUMENTATION ONLY.**
> This file is the single source of truth for visual identity, motion physics, reusable component contracts, and future page development for **HACKUTSAV '27 – NEXT ERA HACKATHON**. Never expose, render, or link this document inside the participant dashboard or public website.

---

## 1. Visual Philosophy & Aesthetic Direction

HACKUTSAV '27 is styled as a **futuristic crimson tactical command center**:
- Deep obsidian darkness layered with flowing translucent crimson energy waves and subtle metallic silver/cream instrumentation.
- Angular, chamfered HUD geometry with crisp 1px metallic borders, corner reticle ticks, and controlled crimson luminescence.
- High-contrast scannability: numbers and primary readouts shine in Metallic Cream Silver (`#D8D2C5`), supported by Muted Silver (`#99969A`) labels and Metallic Crimson (`#B5122A`) active states.
- **Strictly Forbidden:**
  - Blue, cyan, teal, purple, or neon rainbow gradients.
  - Generic SaaS white/gray cards or default Bootstrap components.
  - Heavy frosted-glass blur (`backdrop-filter: blur(24px+)`) that muddies the live background.
  - Unnecessary horizontal underlines or strokes beneath headings and taglines.
  - Cartoon illustrations or flat stock icons where angular HUD iconography belongs.
  - Exposing developer documentation or design rules anywhere in the UI.

---

## 2. Official Color Palette & Metallic Gradients (`src/styles/tokens.css`)

### 2.1 Core Color Tokens

| Token Name | Hex / Value | Usage |
|---|---|---|
| `--hu-obsidian` | `#050506` | Primary void canvas, deep card wells, base background |
| `--hu-obsidian-elevated` | `#0b0709` | Elevated surface base inside HUD panels and select dropdowns |
| `--hu-burgundy` | `#300009` | Deep crimson atmosphere, subtle radial washes, inactive ring tracks |
| `--hu-burgundy-soft` | `rgba(48, 0, 9, 0.56)` | Translucent HUD card interior tint |
| `--hu-crimson` | `#b5122a` | Primary metallic crimson accent, active borders, telemetry highlights |
| `--hu-crimson-bright` | `#e11d38` | Focused reticle segments, high-priority indicators, lightning highlight, focus rings |
| `--hu-crimson-deep` | `#6b0817` | Deep metallic crimson gradient stop |
| `--hu-crimson-glow` | `rgba(181, 18, 42, 0.45)` | Ambient outer/inner crimson bloom |
| `--hu-cream-silver` | `#d8d2c5` | Primary headings, countdown digits, numeric metrics, active text |
| `--hu-silver-highlight` | `#f3efe8` | Specular metallic highlight text, active nav text, primary button text |
| `--hu-muted-silver` | `#99969a` | Secondary labels, metadata, inactive nav items, timestamps |
| `--hu-dim-silver` | `#5e5b60` | Disabled states, fine tick marks, subtle grid lines |

### 2.2 Semantic Status Colors (`src/components/StatusIndicator.tsx`)

| Tone (`IndicatorTone`) | Dot & Text Color | Background | Border |
|---|---|---|---|
| **`confirmed`** (Confirmed / Verified) | `#4ADE80` pulsing dot + `#D8D2C5` text | `rgba(216, 210, 197, 0.08)` | `rgba(216, 210, 197, 0.36)` |
| **`active`** (Active / Next Up / Squad Count) | `#E11D38` pulsing dot + `#F3EFE8` text | `rgba(181, 18, 42, 0.22)` | `rgba(225, 29, 56, 0.58)` |
| **`pending`** (Pending / Upcoming / Opted Out) | `#E5A93C` pulsing dot + `#F3EFE8` text | `rgba(229, 169, 60, 0.12)` | `rgba(229, 169, 60, 0.45)` |
| **`rejected`** (Rejected / Alert) | `#E11D38` pulsing dot + `#FCA5A5` text | `rgba(225, 29, 56, 0.16)` | `rgba(225, 29, 56, 0.62)` |

### 2.3 Metallic Gradients & Shadows (`src/styles/tokens.css`)

```css
/* Metallic Cream-Silver Text & Numeric Gradient (.hu-metallic-text) */
--hu-grad-silver: linear-gradient(180deg, #f3efe8 0%, #d8d2c5 55%, #99969a 100%);

/* Metallic Crimson Bar & Primary Button Gradient */
--hu-grad-crimson: linear-gradient(135deg, #e11d38 0%, #b5122a 50%, #520410 100%);

/* HUD Card Surface Gradient */
--hu-grad-surface: linear-gradient(
  155deg,
  rgba(26, 6, 11, 0.84) 0%,
  rgba(8, 5, 7, 0.9) 60%,
  rgba(5, 5, 6, 0.95) 100%
);

/* Angular Metallic Border Gradient */
--hu-grad-border: linear-gradient(
  135deg,
  rgba(216, 210, 197, 0.34) 0%,
  rgba(181, 18, 42, 0.6) 50%,
  rgba(48, 0, 9, 0.85) 100%
);

/* Card Elevation & Glow */
--hu-shadow-card: 0 18px 42px -18px rgba(0, 0, 0, 0.92),
  0 0 28px -12px rgba(181, 18, 42, 0.25);
--hu-shadow-glow: 0 0 24px rgba(181, 18, 42, 0.35),
  inset 0 1px 0 rgba(216, 210, 197, 0.14);
```

---

## 3. Typography & Font Hierarchy

- **Font Family:** `'Orbitron', -apple-system, BlinkMacSystemFont, sans-serif` (`--hu-font`), loaded from Google Fonts (`weights: 400, 500, 600, 700, 800, 900`) with `font-display: swap`.
- **Utility Classes:**
  - `.hu-metallic-text`: `--hu-grad-silver` gradient text fill with `drop-shadow(0 2px 10px rgba(216, 210, 197, 0.14))`.
  - `.hu-tabular`: `font-variant-numeric: tabular-nums` — mandatory on countdown digits, timestamps, participant/ticket IDs, UTR references, and prize/fee figures.

| Role | Weight | Size | Tracking | Styling |
|---|---|---|---|---|
| **Countdown Digits (Safe Zone)** | `800` (ExtraBold) | `clamp(1.02rem, 1.78vw, 1.32rem)` | `0.05em` | `.hu-metallic-text .hu-tabular .hu-digit-tick`, colon-separated (`DD : HH : MM : SS`) |
| **Welcome / Hero Name** | `800` (ExtraBold) | `clamp(1.35rem, 2.2vw, 1.9rem)` | `0.1em` | `.hu-metallic-text`, uppercase |
| **Card Header Title** | `700` (Bold) | `0.84rem` | `0.14em` | Uppercase, `#D8D2C5` |
| **Subheadings / Field Labels** | `600` (SemiBold) | `0.58rem – 0.68rem` | `0.14em – 0.18em` | Uppercase, `#99969A` |
| **Body Copy** | `400` (Regular) | `0.7rem – 0.82rem` | `0.03em – 0.04em` | `#D8D2C5` at 78%–88% opacity, `line-height: 1.48 – 1.55` |
| **Micro Telemetry / Badges** | `600 – 700` | `0.42rem – 0.62rem` | `0.12em – 0.2em` | Uppercase, `#99969A`, `#D8D2C5`, or `#E11D38` |

> **Rule:** Never place decorative horizontal lines or underlines beneath headings, taglines, or section titles. Use spacing, contrast, and leading accent markers instead.

---

## 4. Global Live Background Specification (`GlobalBackground`)

The global background (`src/components/GlobalBackground.tsx`) runs continuously behind all dashboard layers (`position: fixed; inset: 0; z-index: 0; pointer-events: none`).

### 4.1 Visual Layers (Back to Front)
1. **Obsidian-Burgundy Abyssal Base:** `#050506` fill with breathing focal radial gradient (`#B5122A` -> `#300009` -> `#050506`), plus a subtle diagonal metallic reflection sweep.
2. **Flowing Translucent Crimson Fabric Waves:** 3 canvas-rendered multi-octave sine/quadratic-bezier silk sheets (`#B5122A` / `#E11D38` / `#300009`) with cream-silver specular rim edges (`rgba(216, 210, 197, 0.06–0.09)`).
3. **Deep Black Smoky Layers:** 4 slow-drifting volumetric obsidian fog patches (`darkness: 0.68–0.78`) creating layered depth.
4. **Floating Red Energy Ribbons:** 3 luminous crimson-to-silver sinusoidal filaments sweeping horizontally across depth planes.
5. **Subtle Glowing Particles:** 58 depth-sorted micro-embers drifting upward with sinusoidal lateral sway and alpha pulsing (20% cream-silver accented, 80% crimson).
6. **Pointer Parallax & Edge Vignette:** Damped pointer-driven parallax (`±12px` X / `±9px` Y max, scaled by layer depth) and soft radial edge vignette.

### 4.2 Continuity & Performance Guarantees
- Continuous elapsed-time trigonometric math (`dt` clamped to `<= 0.05s`) — zero loop seams or restarts.
- Single `<canvas>` with `devicePixelRatio` clamped to `1.5`, pausing updates when `document.hidden` is true.
- Honors `prefers-reduced-motion: reduce` (`motionScale = 0.2`).

---

## 5. Signature Circular Motion Animation (`AnimatedMotionCircle`)

The countdown centerpiece (`src/components/AnimatedMotionCircle.tsx`) is an open-background multi-ring SVG HUD rotor (`width: min(100%, 490px)`, `aspect-ratio: 1 / 1`) mounted inside `.hu-countdown-stage` (no solid card or opaque panel). `GlobalBackground` waves, smoky layers, and particles remain visible around and through the mechanism.

### 5.1 Concentric Ring Architecture (Outer to Inner, `500x500` ViewBox)
1. **Ring 1 — Outer Perimeter Ticks (`r = 243`):** 48 precision degree ticks with crimson cardinal notches (`24°/s`).
2. **Ring 2 — Segmented Crimson Armor (`r = 222`):** Asymmetric glowing `#E11D38` / `#B5122A` HUD arcs with cream-silver secondary track (`r = 216`) (`46°/s`).
3. **Ring 3 — Metallic Light Reflection Sweep (`r = 229`):** Specular silver-crimson sweep arc (`62°/s`).
4. **Progress Indicator — Registration Window Arc (`r = 204`):** Stationary 12-o'clock-anchored arc representing real-time registration period elapsed ratio (`snapshot.progressRatio`: `0` before Jan 1, `elapsed / windowSpan` during Jan 1–Feb 14, `1` closed) with glowing tip marker.
5. **Ring 4 — Fine Vernier Scale (`r = 186..195`):** 120 radial measurement ticks (`17°/s`).
6. **Ring 5 — Luminous Crimson Energy Segments (`r = 179`) & Live Second-Pulse Ring (`r = 172`):** Glowing red arc segments (`74°/s`) paired with a 60-second tick progress halo.
7. **Ring 6 — Inner Containment Bezel (`r = 164`):** Metallic cream-silver boundary (`34°/s`) preserving a clearly visible empty safe-zone gap around the stationary inner content (`width: 54%`).
8. **Ring 7 — Orbiting Micro-Particles:** 6 subtle crimson and cream-silver orbital nodes (`54°/s`).

### 5.2 Transparent Smoked-Glass / Black Slit-Glass Text Backing
- Selective text elements inside the stationary safe zone (`HACKUTSAV '27` heading, registration phase badge, `DD : HH : MM : SS` digits, `DAYS / HOURS / MINUTES / SECONDS` labels, and sublabel) use `.hu-slit-glass` / `.hu-slit-glass--pill`:
  - High transparency obsidian tint (`rgba(5, 5, 6, 0.28–0.38)`), `backdrop-filter: blur(3px)`, hairline top/bottom specular rim, and zero solid opaque rectangles or thick borders.
  - Per-unit `.hu-digit-tick` (`240ms`) micro-transition triggers cleanly when a digit value updates.

### 5.3 Mandatory Mouse-Proximity Physics
- **Direction:** **CLOCKWISE ONLY** (`angles[i] = (angles[i] + speedDegPerSec * effectiveFactor * dt) % 360` with `speedDegPerSec > 0`; never negative, never counterclockwise).
- **Distance Measurement:** Euclidean distance `d` from `(clientX, clientY)` to container center `(cx, cy)`, normalized against `influenceRadius = max(radius * 2.5, 400px)` and `innerZone = radius * 0.36`.
- **Target Speed Factor (cubic `smoothstep`):**
  - **Far away (`d >= influenceRadius`) or cursor outside window:** `1.0` (high-RPM nominal cruising speed).
  - **Approaching (`innerZone < d < influenceRadius`):** Smooth cubic RPM deceleration toward zero.
  - **At center (`d <= innerZone`):** `0.0` (smoothly loses all RPM and comes to a complete stop at the center, while intensifying the ambient crimson halo `hoverGlow` for `d <= radius * 1.05`).
  - **Moving away:** Smoothly accelerates clockwise back toward `1.0`.
- **Interpolation:** Exponential smoothing every frame (`1 - Math.exp(-dt * 4.5)` with zero-snap below `0.0015` when targeting `0`), guaranteeing zero sudden jumps.
- **Stationary Core Guarantee:** Logo, heading, status badge, countdown digits, and labels live in an independent non-transformed HTML layer centered inside the safe zone. **No rotation transform is ever applied to the core content.**
- **Mobile / Touch:** Defaults smoothly to `0.85` cruising speed and slows smoothly to `0` (complete stop) during active touch hold, accelerating back to `0.85` on release.

---

## 6. Official Event Timeline & Countdown Logic (`src/utils/countdown.ts`)

- **Event Timezone:** `Asia/Kolkata` (`UTC+05:30`). Evaluated deterministically against ISO-8601 `+05:30` timestamps regardless of client locale:
  - **Registration Opens:** `2027-01-01T00:00:00+05:30`
  - **Registration Closes:** `2027-02-14T23:59:59+05:30` (45-day registration window)
  - **Hackathon Date:** `2027-02-19T09:00:00+05:30` (24-Hour Hackathon)
- **Dynamic Display States (`computeRegistrationCountdown`):**
  1. `BEFORE_OPEN` (`now < REG_OPEN`): Headline `"REGISTRATION OPENS IN"`, sublabel `"WINDOW: JAN 01 – FEB 14, 2027 (IST)"`, `progressRatio: 0`.
  2. `OPEN` (`REG_OPEN <= now <= REG_CLOSE`): Headline `"REGISTRATION ENDS IN"`, sublabel `"45-DAY WINDOW // JAN 01 – FEB 14, 2027"`, `progressRatio: elapsed / windowSpan`.
  3. `CLOSED` (`now > REG_CLOSE`): Displays `"REGISTRATION CLOSED"`, sublabel `"HACKATHON DATE // 19 FEBRUARY 2027"`, `progressRatio: 1`.

---

## 7. Component Specifications & Standards

### 7.1 Live Reusable Components (`src/components/`)
1. `GlobalBackground` — Full-viewport animated crimson/obsidian canvas layer.
2. `AnimatedMotionCircle` — Open-background clockwise mouse-proximity HUD rotor + stationary countdown core.
3. `DashboardLayout` — Sticky header + persistent desktop rail / mobile drawer + workspace shell (`max-width: 1460px`).
4. `DashboardHeader` — `HackUtsavLogo`, `HACKUTSAV '27` branding, live notification bell with unread count badge, circular participant avatar, name, and role.
5. `DashboardSidebar` — 10-item futuristic vertical navigation rail (`Dashboard`, `My Team`, `My Profile`, `My Ticket`, `Payment Details`, `Event Schedule`, `Food Schedule`, `Announcements`, `Contact Organizers`, and `Logout`) with custom angular SVG icons, active crimson indicator bar, unread announcement badge, and mobile drawer.
6. `MetallicCard` — Angular chamfered container (`.hu-card`, optional `.hu-card--featured` border sweep and `.hu-card--interactive` hover lift), top-left crimson and bottom-right silver corner reticle brackets, optional title/subtitle/icon/headerRight slot.
7. `MetallicButton` — Chamfered tactical button (`6px` corner cut) in `primary`, `secondary`, and `ghost` variants (`sm` and `md` sizes).
8. `StatusIndicator` — Telemetry badge (`confirmed`, `active`, `pending`, `rejected`) with pulsing micro-dot and `4px` chamfered frame.
9. `NotificationPanel` — Dropdown/overlay command alerts panel connected to live backend announcements with mark-read and mark-all-read actions.
10. `QRCodeMatrix` — Real scannable QR matrix renderer powered by `qrcode` (`#050506` foreground on `#D8D2C5` metallic cream background inside a crimson chamfered frame).
11. `HudIcons` — Centralized angular SVG icon suite (`HackUtsavLogo`, navigation icons, `IconLightning`, `IconBell`, `IconMenu`, `IconClose`).
12. `AvatarUploadModal` — Interactive circular DP preview, drag-to-reposition, zoom slider (`1x–3x`), and canvas cropper outputting JPG/PNG/WEBP (`<= 5 MB`) with confirm/cancel controls.

### 7.2 Card Borders, Forms & Elevation (`src/styles/global.css`)
- **Card Chamfer Clip-Path:** `polygon(0 12px, 12px 0, calc(100% - 14px) 0, 100% 14px, 100% calc(100% - 12px), calc(100% - 12px) 100%, 14px 100%, 0 calc(100% - 14px))` with `backdrop-filter: blur(8px)` and `1px` masked `--hu-grad-border` outline.
- **Featured Shimmer:** `.hu-card--featured::after` runs `@keyframes huBorderSweep` (`7s linear infinite`).
- **HUD Form Controls:** `.hu-input`, `.hu-select`, `.hu-textarea` use `rgba(5, 5, 6, 0.78)` fill, `6px` chamfered corners, and crimson focus illumination (`border-color: var(--hu-crimson)`, `box-shadow: 0 0 16px rgba(181, 18, 42, 0.28)`).
- **Hover Transition:** `transform 240ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 240ms ease`.

### 7.3 Spacing, Layout Grid & Live Modules
- **Shell Geometry:** `--hu-sidebar-width: 256px` (`232px` at `<= 1279px`), `--hu-header-height: 70px`, workspace padding `22px 24px 36px` (`14px 14px 28px` on mobile), `max-width: 1460px`.
- **Main Dashboard Overview (`src/views/DashboardOverview.tsx`):**
  - **Hero Grid (`.hu-hero-grid` — `1fr 1.32fr 0.92fr`, `gap: 20px`, `align-items: center`):**
    - Left: Welcome banner (`PARTICIPANT DASHBOARD`, `WELCOME BACK`, participant name, `READY FOR THE NEXT ERA?`) + separate `REGISTRATION` and `PAYMENT` status panels.
    - Center: `.hu-countdown-stage` hosting `AnimatedMotionCircle` directly over `GlobalBackground`.
    - Right: `REGISTRATION WINDOW` (`JAN 01 – FEB 14, 2027`), `HACKATHON DATE` (`19 FEBRUARY 2027`), and `GRAND BOUNTY HIGHLIGHT` (`24 HRS - 24,000/-` with `IconLightning`).
  - **Telemetry & Operations Grid (`.hu-telemetry-grid` — 12 columns, `gap: 18px`):**
    - `MY TEAM` (`hu-col-4`), `MY TICKET` with live QR (`hu-col-4`), `TEAM MEMBERS` roster (`hu-col-4`), `UPCOMING SCHEDULE` vertical timeline (`hu-col-7`), `ANNOUNCEMENTS` feed (`hu-col-5`).
- **Full Functional Views (`src/views/` + `server/index.ts`):**
  - `TeamView`, `ProfileView`, `TicketView` (with PNG QR download & ID copy), `PaymentView`, `ScheduleView`, `FoodScheduleView`, `AnnouncementsView`, `ContactView`, plus session Logout / Re-authentication screen in `App.tsx`, all persisted to `server/data/db.json`.

---

## 8. Responsive Design Breakpoints (`src/styles/global.css`)

| Breakpoint | Width | Live Behavior |
|---|---|---|
| **Mobile** | `< 768px` | Sidebar becomes slide-in drawer (`272px`, `max-width: 84vw`); `.hu-header-user-meta` hides; `.hu-hero-grid`, `.hu-two-col`, `.hu-three-col` stack to `1fr`; `.hu-countdown-stage` sets `min-height: 320px`; zero horizontal overflow (`overflow-x: hidden`). |
| **Tablet** | `768px – 1023px` | Persistent sidebar hides and mobile menu button activates drawer; 12-col telemetry cards span `6` (`hu-col-4..8 -> span 6`); `.hu-three-col` becomes 2 columns. |
| **Laptop** | `1024px – 1279px` | Persistent `232px` sidebar; `.hu-hero-grid` becomes `1fr 1fr` with `.hu-hero-center` spanning full width (`grid-column: 1 / -1; order: -1`). |
| **Desktop** | `>= 1280px` | Full `256px` sidebar; 3-column `.hu-hero-grid` (`1fr 1.32fr 0.92fr`) + 12-column telemetry grid. |

---

## 9. Animation Performance & Accessibility Standards

- **GPU-Friendly Transforms:** Animate only `transform` and `opacity` on DOM nodes; isolate continuous wave/smoke/ribbon/particle rendering inside `GlobalBackground` `<canvas>`.
- **Frame Stability:** `dt` clamped to `<= 0.05s` so tab switches never cause rotation jumps.
- **Keyboard & Screen Reader Access:**
  - Focus-visible outline (`2px solid #E11D38`, `2px` offset) on all interactive elements.
  - Countdown updates use `aria-live="off"` on per-second ticks with a descriptive `aria-label` on the countdown region.
  - Text contrast maintains `>= 4.5:1` (`#D8D2C5` on `#050506` exceeds `13:1`).
  - Honors `@media (prefers-reduced-motion: reduce)`.

---

## 10. Reusable Page-Development Prompt Template

See [UI_PROMPT_LIBRARY.md](./UI_PROMPT_LIBRARY.md) for the complete set of project prompt templates. Base template for new pages:

```text
Create a new HACKUTSAV '27 module/page named [PAGE_NAME] following DESIGN_SYSTEM.md and DEVELOPMENT_RULES.md.
Requirements:
- Wrap inside DashboardLayout with activeNav="[NAV_ID]".
- Use MetallicCard, MetallicButton, and StatusIndicator components exclusively; do not introduce plain SaaS cards, blue/purple colors, or decorative heading underlines.
- Typography: Orbitron family only; tabular-nums on all metrics, dates, and IDs; Metallic Cream Silver (#D8D2C5) for numbers/headings and Muted Silver (#99969A) for secondary metadata.
- Surface: Dark translucent obsidian-burgundy (#050506 / #300009) with angular chamfered borders and crimson (#B5122A) active glows so GlobalBackground remains visibly animated behind cards.
- Connect all state to the Express backend API (/api/...) with persistent storage.
- Verify responsive behavior at 375px, 768px, and 1440px with zero horizontal overflow.
```

---

## 11. Rules for Extending & Modifying the Design

1. **Token-First Changes:** Every color, border radius/chamfer, gradient, or spacing tweak must be updated in `src/styles/tokens.css` AND documented in this file.
2. **No Duplicate Components:** Reuse `MetallicCard`, `MetallicButton`, `StatusIndicator`, `AnimatedMotionCircle`, `QRCodeMatrix`, `HudIcons`, and `GlobalBackground`. Extend via props/variants rather than cloning files.
3. **Palette Integrity:** Any change introducing non-approved hues (especially blue, purple, teal) or generic UI kit defaults must be rejected.
4. **Page Protection & Documentation Sync:** Follow [DEVELOPMENT_RULES.md](./DEVELOPMENT_RULES.md) before modifying existing pages, and synchronize approved design updates into `DESIGN_SYSTEM.md` while keeping all `.md` documentation strictly out of the runtime UI.
