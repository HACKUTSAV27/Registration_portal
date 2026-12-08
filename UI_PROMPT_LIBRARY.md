# HACKUTSAV '27 — UI PROMPT LIBRARY

> **INTERNAL REPOSITORY DOCUMENTATION ONLY.**
> This file preserves the exact verbatim UI prompts recovered from this project's development history alongside reusable prompt templates extracted from them. Never render or expose this document inside the participant dashboard or public website.

---

## 1. Recovery & Provenance Audit

| Prompt Record | Recovery Status | Scope |
|---|---|---|
| **Prompt 01:** Participant Dashboard — Final Master Development Prompt | **Recovered Verbatim** (Session Turn 1, `2026-12-07`) | Full Participant Dashboard, `DESIGN_SYSTEM.md`, Visual Identity, Global Background, Circular Motion, Header, Sidebar, Countdown, Cards, Architecture |
| **Prompt 02:** Final Countdown Component Refinement | **Recovered Verbatim** (Session Turn 2, `2026-12-08`) | `AnimatedMotionCircle`, `DashboardOverview` countdown stage, `global.css` slit-glass, `countdown.ts` progress ratio |
| **Pre-Session Prompts:** Earlier standalone countdown refinement prompt referenced in Prompt 02 (*"This prompt extends the previous countdown refinement instructions"*), plus any external landing/admin/volunteer dashboard prompts | **Unavailable / Not Recoverable** | Not present in repository history or this conversation transcript |

> **Integrity Policy:** Unavailable historical prompts are explicitly marked as unrecoverable rather than reconstructed or fabricated.

---

## 2. Recovered Verbatim Prompts

### Prompt 01: HACKUTSAV '27 – Participant Dashboard (Final Master Development Prompt)

- **Prompt Title:** `HACKUTSAV '27 – PARTICIPANT DASHBOARD // FINAL MASTER DEVELOPMENT PROMPT`
- **Purpose:** Establish the permanent design system (`DESIGN_SYSTEM.md`), visual identity, continuous live crimson/obsidian background, interactive clockwise circular countdown (`AnimatedMotionCircle`), dashboard shell, all 10 sidebar modules, backend API integration, responsive behavior, and verification workflow.
- **Applies To:**
  - Root documentation: `DESIGN_SYSTEM.md`
  - Shell & layout: `src/App.tsx`, `src/components/DashboardLayout.tsx`, `src/components/DashboardHeader.tsx`, `src/components/DashboardSidebar.tsx`, `src/components/NotificationPanel.tsx`
  - Signatures & primitives: `src/components/GlobalBackground.tsx`, `src/components/AnimatedMotionCircle.tsx`, `src/components/MetallicCard.tsx`, `src/components/MetallicButton.tsx`, `src/components/StatusIndicator.tsx`, `src/components/QRCodeMatrix.tsx`, `src/components/HudIcons.tsx`
  - Styles & logic: `src/styles/tokens.css`, `src/styles/global.css`, `src/utils/countdown.ts`
  - Views & backend: `src/views/*.tsx`, `server/index.ts`, `server/data/store.ts`
- **Relevant Reference Images:** Prompt text referenced an attached visual specification, though no image attachment was delivered in Turn 1 of this session.
- **Additional Implementation Instructions:** Keep `DESIGN_SYSTEM.md` strictly internal; avoid blue/purple gradients, generic SaaS/Bootstrap cards, decorative heading underlines, or hardcoded countdown values; build, run, and verify.

#### Verbatim Prompt Content

````text
# HACKUTSAV '27 – PARTICIPANT DASHBOARD
## FINAL MASTER DEVELOPMENT PROMPT

Build a premium, futuristic, fully functional participant dashboard for HACKUTSAV '27 – NEXT ERA HACKATHON.

The attached reference image is the primary visual specification.

Reproduce its layout, proportions, colors, lighting, visual hierarchy and cinematic atmosphere as closely as possible.

This must be an actual working web application, not a static mockup.

---

# 1. PERMANENT DESIGN RULES DOCUMENTATION

Before developing the dashboard, create a Markdown file in the root directory:

**DESIGN_SYSTEM.md**

IMPORTANT: This is an internal project documentation file. It must never appear anywhere in the participant dashboard or public website.

Its purpose is to preserve the permanent design rules, reusable component specifications and master prompts for future development.

Document the following:

- Official color palette and metallic gradients.
- Orbitron typography and font hierarchy.
- Background animation specifications.
- Circular motion animation specifications.
- Mouse-proximity interaction behavior.
- Component styling and reusable components.
- Card borders, buttons, icons and navigation.
- Layout and spacing standards.
- Responsive design requirements.
- Animation performance guidelines.
- Accessibility standards.
- Reusable page-development prompt template.
- Rules for extending and modifying the existing design.

The document must be detailed enough that another developer can read it and reproduce the same visual experience without guessing.

Store the design rules and reusable prompts in this file.

Keep it updated whenever an approved permanent design change is made.

**Do not create a design-system page, design-rules panel, documentation card or developer information section in the actual website.**

---

# 2. OFFICIAL VISUAL IDENTITY

Primary colors:

- Obsidian Black: #050506
- Deep Crimson Burgundy: #300009
- Metallic Crimson: #B5122A
- Metallic Cream Silver: #D8D2C5
- Muted Silver: #99969A

Typography:

- Primary font: Orbitron.
- Headings: Orbitron Bold.
- Subheadings: Orbitron SemiBold.
- Body: Orbitron Regular.
- Numbers: Metallic cream/silver styling.

The entire interface must maintain this metallic crimson identity.

No blue or purple gradients.

---

# 3. GLOBAL LIVE BACKGROUND

Create a continuously animated background across the entire dashboard.

Visual elements:

- Flowing translucent crimson fabric-like waves.
- Deep black smoky layers.
- Floating red energy ribbons.
- Subtle glowing particles.
- Soft metallic reflections.
- Layered depth and parallax.

The background must look alive.

Requirements:

1. Continuous floating motion.
2. Seamless transitions.
3. No visible animation restarting.
4. Smooth and pleasant movement.
5. Subtle light variations.
6. No excessive flashing.
7. Optimized rendering performance.

Do not use a static wallpaper with a few moving particles.

The background should extend behind every dashboard component.

Implement it as a reusable global background component.

---

# 4. SIGNATURE CIRCULAR MOTION ANIMATION

The circular countdown is the visual centerpiece.

Create a reusable component called:

AnimatedMotionCircle

It must feature:

- Multiple concentric rings.
- Metallic crimson edges.
- Glowing red segments.
- Fine circular markings.
- Subtle particle effects.
- Different rotation speeds for different rings.
- Premium futuristic HUD styling.

## Mouse-proximity-based rotation

This is a mandatory interactive feature.

The circular rings must respond to cursor proximity.

BEHAVIOR:

**Cursor far away:**
- Rings rotate faster.

**Cursor approaching:**
- Rotation gradually slows down.

**Cursor very close:**
- Rings rotate very slowly.

**Cursor moving away:**
- Rings gradually accelerate.

Technical requirements:

- Clockwise rotation ONLY.
- Never rotate counterclockwise.
- Smooth speed interpolation.
- No sudden speed changes.
- Different concentric rings can have different speeds.
- The center content must remain stationary.
- No cursor movement should cause the countdown digits to rotate.

For mobile and touch devices, provide smooth default motion.

Do not implement this as a video, GIF or static visual. It must be a real interactive animation using the frontend rendering technology.

---

# 5. DASHBOARD HEADER

Create a premium horizontal header containing:

- HackUtsav '27 logo.
- Event branding.
- Notification icon.
- Participant profile image.
- Participant name.
- Participant role.

Maintain the proportions shown in the reference.

---

# 6. LEFT SIDEBAR

Create a futuristic vertical navigation panel.

Navigation items:

1. Dashboard
2. My Team
3. My Profile
4. My Ticket
5. Payment Details
6. Event Schedule
7. Food Schedule
8. Announcements
9. Contact Organizers
10. Logout

Requirements:

- Custom icons.
- Metallic silver typography.
- Crimson active indicator.
- Smooth hover effects.
- Subtle glowing borders.
- Consistent spacing.

Do not use a default Bootstrap sidebar.

---

# 7. CENTRAL COUNTDOWN

The central circle must display the registration countdown.

OFFICIAL DATES:

Registration opens: January 1, 2027.

Registration closes: February 14, 2027.

Hackathon date: February 19, 2027.

The registration period is 45 days.

The countdown must calculate actual remaining time dynamically.

Display:

DAYS : HOURS : MINUTES : SECONDS

Behavior:

- Before January 1: Show time until registration opens.
- From January 1 until February 14: Show remaining registration time.
- After registration closes: Show REGISTRATION CLOSED.
- Do not hardcode a permanent 45-day countdown.
- Use the actual date and time.
- Handle timezone consistently using the configured event timezone.

The countdown content must remain stationary while the circular rings animate.

IMPORTANT:

Do not confuse the 45-day registration period with the hackathon date.

The hackathon takes place on February 19, 2027.

---

# 8. EVENT DATE PANELS

Create two premium information cards.

REGISTRATION WINDOW:
JAN 01 – FEB 14, 2027

HACKATHON DATE:
19 FEBRUARY 2027

Use calendar icons, metallic text and glowing crimson borders.

---

# 9. PRIZE HIGHLIGHT

Create a prominent event highlight card.

Display exactly:

**24 HRS - 24,000/-**

Use a metallic crimson lightning icon.

The information must be visually prominent but must not overpower the countdown.

---

# 10. MAIN PARTICIPANT DASHBOARD

## Welcome section

Display:
- Participant name.
- PARTICIPANT DASHBOARD label.
- WELCOME message.
- READY FOR THE NEXT ERA?

## My Team

Display:
- Team name.
- Domain.
- Project name.
- Team members.

## My Ticket

Display:
- Unique participant ID.
- Actual QR code.
- Registration confirmation status.

## Registration and Payment

Two separate status panels:

- Registration: Confirmed / Pending.
- Payment: Verified / Pending / Rejected.

## Team Members

Display:
- Member photographs or avatars.
- Member count.
- Team information.

## Upcoming Schedule

Create a vertical timeline containing:
- Day.
- Time.
- Activity.
- Progress indicators.

## Announcements

Display:
- Organizer announcements.
- Timestamps.
- Notification indicators.

All information must be connected to actual backend data wherever the relevant backend modules exist.

---

# 11. VISUAL DESIGN RULES

Use:

- Angular futuristic card borders.
- Dark translucent surfaces.
- Metallic outlines.
- Crimson glow.
- Layered shadows.
- Subtle animated borders.
- Smooth hover transitions.

Avoid:

- Generic SaaS dashboards.
- Default Bootstrap styling.
- Static backgrounds.
- Excessive glassmorphism.
- Cartoon graphics.
- Unnecessary decorative underlines.
- Unnecessary horizontal strokes below headings or taglines.
- Developer documentation or design-system information in the UI.

Keep the interface visually close to the reference image.

---

# 12. DEVELOPMENT ARCHITECTURE

Before coding:

1. Inspect the existing repository.
2. Understand the existing frontend and backend.
3. Identify the current framework and dependencies.
4. Preserve existing project architecture.
5. Avoid overwriting unrelated files.

Create reusable components for:

- GlobalBackground
- AnimatedMotionCircle
- DashboardLayout
- DashboardHeader
- DashboardSidebar
- MetallicCard
- MetallicButton
- StatusIndicator
- NotificationPanel

Centralize styling and animation logic.

Avoid duplicate implementations.

Use shared design tokens.

The DESIGN_SYSTEM.md file must remain the permanent documentation reference for future developers.

---

# 13. RESPONSIVE DESIGN

Support:

- Desktop.
- Laptop.
- Tablet.
- Mobile.

On mobile:

- Convert the sidebar into a navigation drawer.
- Keep the circular countdown prominent.
- Stack dashboard cards intelligently.
- Maintain the same visual identity.
- Prevent horizontal overflow.

---

# 14. FINAL TESTING

After implementation:

- Run the application.
- Compare the result against the supplied reference image.
- Verify all dashboard navigation.
- Verify the countdown calculations.
- Test the circular mouse-proximity animation.
- Verify clockwise-only rotation.
- Test continuous background movement.
- Check mobile and desktop layouts.
- Check performance.
- Fix visual inconsistencies.

Do not stop after generating a design preview.

Build, run, inspect and refine the actual application.

## FINAL PRIORITIES

1. Match the reference image.
2. Create DESIGN_SYSTEM.md as internal permanent documentation.
3. Implement the continuous animated background.
4. Implement the interactive circular motion mechanism.
5. Build the functional participant dashboard.
6. Preserve a reusable architecture for future development.

The final result must feel like a premium futuristic hackathon command center, not a conventional college website.
````

---

### Prompt 02: HACKUTSAV '27 – Final Countdown Component Refinement

- **Prompt Title:** `HACKUTSAV '27 – FINAL COUNTDOWN COMPONENT REFINEMENT // PRESERVE EXISTING DASHBOARD DESIGN`
- **Purpose:** Integrate the circular countdown directly into the live background (removing any solid card box), add nearly invisible transparent black slit-glass behind selective text, enlarge the ring mechanism, create a spacious central safe zone with reduced countdown typography (~65–75%), add circular registration-period progress & hover illumination, and strictly preserve all other dashboard components.
- **Applies To:**
  - `src/components/AnimatedMotionCircle.tsx`
  - `src/views/DashboardOverview.tsx` (countdown container wrapper only)
  - `src/styles/global.css` (`.hu-countdown-stage`, `.hu-slit-glass`, `.hu-slit-glass--pill`, `.hu-digit-tick`, hero grid spacing)
  - `src/utils/countdown.ts` (`progressRatio`)
  - `DESIGN_SYSTEM.md` (Section 5 sync)
- **Relevant Reference Images:**
  - Supplied visual reference image from Session Turn 2 (`media_1796702237132_02c0c24f.jpg` — stored in session artifacts at `C:/Users/HP/.gemini/antigravity/brain/8d92ae95-ba86-44a8-ae1a-c32a72135a0e/.user_uploaded/media_1796702237132_02c0c24f.jpg`).
- **Additional Implementation Instructions:** Inspect existing code and modify only the necessary countdown components, styles, and animation logic. Do not regenerate the entire dashboard or alter sidebar, header, team, ticket, payment, schedule, or announcement modules.

#### Verbatim Prompt Content

````text
# HACKUTSAV '27 – FINAL COUNTDOWN COMPONENT REFINEMENT
## PRESERVE EXISTING DASHBOARD DESIGN

Modify the existing HackUtsav participant dashboard countdown component using the supplied visual reference.

This prompt extends the previous countdown refinement instructions. Implement all requirements together.

IMPORTANT: Do not redesign the dashboard or change its existing visual identity.

## 1. THE COUNTDOWN IS PART OF THE BACKGROUND

The circular countdown must visually integrate into the animated background environment.

It must NOT look like:
- A conventional dashboard card.
- A floating text label.
- A solid panel placed over the background.
- An isolated countdown widget.

The circular HUD should appear to be a futuristic mechanism naturally existing within the crimson and obsidian environment.

The background's moving waves, particles and lighting must remain visible around and through the circular mechanism.

## 2. TRANSPARENT GLASS / BLACK SLIT GLASS FOR TEXT

Currently, some text labels obscure the animated background.

Fix this without hiding the background.

Implement an extremely subtle transparent smoked-glass or black slit-glass treatment behind text elements where necessary.

Requirements:

- Nearly invisible glass appearance.
- Obsidian-black translucent tint.
- Very subtle backdrop blur.
- High transparency.
- No solid opaque rectangles.
- No thick borders.
- No excessive glassmorphism.
- No unnecessary card-like appearance.

The crimson background animation must remain partially visible through these surfaces.

Use this treatment selectively for:
- Countdown heading.
- Registration status.
- Countdown digits.
- DAYS, HOURS, MINUTES and SECONDS labels.

The text must remain readable without visually blocking the background.

The glass treatment should blend naturally with the surrounding environment.

## 3. INCREASE THE CIRCULAR MECHANISM

Increase the overall diameter of the circular mechanism.

Give the rotating rings sufficient room to move independently.

Maintain:
- Multiple concentric rings.
- Metallic crimson edges.
- Fine measurement markings.
- Glowing red segments.
- Layered circular depth.
- Subtle particles.

Do not let the circle overlap other dashboard cards.

## 4. CENTRAL SAFE ZONE

Create a larger inner area inside the rotating mechanism.

The central content must remain completely stationary.

Reduce countdown typography to approximately 65–75% of its previous size.

Maintain clear separation between:
- HackUtsav logo.
- Event heading.
- Registration status.
- Countdown digits.
- Time labels.

The rotating rings must never interfere with these elements.

Maintain a clearly visible empty gap between the rotating ring mechanism and the central content.

## 5. ADVANCED MOUSE-PROXIMITY ROTATION

Preserve the existing interactive animation.

Cursor far from circle:
- Faster clockwise rotation.

Cursor approaching:
- Gradually slow down.

Cursor very close:
- Very slow clockwise rotation.

Cursor moving away:
- Gradually accelerate.

Technical requirements:
- Clockwise rotation only.
- Independent speeds for concentric rings.
- Smooth interpolation.
- No sudden speed changes.
- No counterclockwise movement.
- No rotation of central text or countdown.

## 6. MAKE THE COUNTDOWN MORE INTERACTIVE

Add:
- Smooth digit transitions.
- Animated circular progress indicator.
- Subtle crimson illumination on hover.
- Metallic light reflections.
- Fine animated tick marks.
- Gentle visual feedback as the countdown changes.

The circular progress should represent the actual registration period, not an arbitrary animation.

Do not add unnecessary buttons or controls.

## 7. COUNTDOWN DATE LOGIC

Registration opens: January 1, 2027.

Registration closes: February 14, 2027.

Hackathon date: February 19, 2027.

Display:

DAYS : HOURS : MINUTES : SECONDS

Before registration opens:
Show the time remaining until January 1.

During registration:
Show the time remaining until February 14.

After registration closes:
Display REGISTRATION CLOSED.

Do not hardcode 45 days as a permanently running countdown.

Calculate using the actual date, time and configured event timezone.

Keep the separate 45-hour hackathon timer independent and admin-controlled.

## 8. BACKGROUND PRESERVATION

The entire dashboard background must remain continuously animated.

Preserve:
- Floating crimson fabric-like waves.
- Black smoky layers.
- Moving energy ribbons.
- Subtle particles.
- Metallic reflections.
- Smooth parallax.

Do not freeze, cover or replace the background when displaying countdown text.

## 9. STRICT DESIGN PRESERVATION

Do not modify:
- Existing dashboard layout.
- Sidebar.
- Header.
- Team card.
- Ticket card.
- Payment section.
- Schedule.
- Announcements.
- Existing brand identity.
- Obsidian Black and Crimson Burgundy palette.
- Metallic Cream Silver typography.
- Orbitron font.

Do not add documentation information to the participant interface.

Inspect the existing code and modify only the necessary countdown components, styles and animation logic.

Do not regenerate the entire dashboard.

## 10. FINAL ACCEPTANCE CRITERIA

The finished countdown must have:

1. A larger circular mechanism.
2. Smaller and readable countdown typography.
3. A spacious central safe zone.
4. Independently rotating clockwise rings.
5. Mouse-proximity-based speed control.
6. Transparent smoked-glass text backing.
7. Background visibility through the glass.
8. Smooth continuous background animation.
9. Accurate registration countdown.
10. No interference between text and rotating elements.

FINAL VISUAL GOAL:

The countdown should look like an advanced futuristic mechanical instrument embedded within a living crimson-black environment.

The glass should be almost invisible. The background should remain alive. The circular mechanism should have room to breathe.

Do not sacrifice the existing design to achieve these changes.
````

---

### Unavailable / Unrecovered Prompts

- **Pre-Session Countdown Refinement Prompt (referenced by Prompt 02):** Prompt 02 mentions *"This prompt extends the previous countdown refinement instructions."* Those earlier standalone instructions were issued prior to the current workspace/session and cannot be recovered verbatim from the repository or session logs.
- **Any External Portal Prompts (Landing Page / Admin Dashboard / Volunteer Dashboard):** Only the Participant Dashboard exists in this repository; any prompts used for separate portals outside this workspace are unavailable.

---

## 3. Reusable Prompt Templates (Extracted from Project Prompts)

All `[PLACEHOLDERS]` below must be replaced before submitting a prompt. Every template enforces `DEVELOPMENT_RULES.md` and `DESIGN_SYSTEM.md`.

### 3.1 Template — New Dashboard Page

```text
# HACKUTSAV '27 – NEW DASHBOARD PAGE: [PAGE_TITLE]

Before coding, read DEVELOPMENT_RULES.md, DESIGN_SYSTEM.md, and UI_PROMPT_LIBRARY.md.

Create a new dashboard view at src/views/[VIEW_FILE_NAME].tsx for [TARGET_PORTAL_OR_ROLE] and wire it to navigation item "[NAV_LABEL]" (nav id: "[NAV_ID]") inside DashboardLayout.

## Functional Requirements
- Connect to backend endpoint(s): [API_ENDPOINTS] and persist updates in [DATA_STORE_PATH].
- Display: [LIST_OF_DATA_FIELDS_AND_INTERACTIONS].
- Include loading, error, and feedback states using existing HUD controls.

## Visual & Design System Requirements
- Palette strictly Obsidian Black (#050506), Deep Crimson Burgundy (#300009), Metallic Crimson (#B5122A), Metallic Cream Silver (#D8D2C5), and Muted Silver (#99969A). No blue or purple gradients.
- Typography: Orbitron family only; tabular-nums on metrics, dates, IDs, and currency.
- Reuse MetallicCard, MetallicButton, and StatusIndicator exclusively. Do not add decorative heading underlines or expose internal documentation in the UI.
- Keep GlobalBackground visible behind translucent angular cards.

## Scope & Validation
- Do not modify unrelated views or components (Header, Sidebar structure, AnimatedMotionCircle, or existing pages).
- Verify desktop (1440px), tablet (768px), and mobile (375px) with zero horizontal overflow, and run npm run build.
```

### 3.2 Template — New Internal Page

```text
# HACKUTSAV '27 – NEW INTERNAL / SUB-ROUTE PAGE: [PAGE_TITLE]

Before coding, read DEVELOPMENT_RULES.md and DESIGN_SYSTEM.md.

Build a focused internal page at src/views/[VIEW_FILE_NAME].tsx accessible from [PARENT_VIEW_OR_TRIGGER].

## Requirements
- Purpose: [PAGE_PURPOSE_AND_USER_FLOW].
- Data & API: Fetch and submit via [API_ENDPOINTS] with TypeScript interfaces in src/types/[TYPE_FILE].ts.
- Layout: Wrap inside DashboardLayout (or provide a clear MetallicButton back-navigation to [PARENT_NAV_ID]) while preserving GlobalBackground.
- Styling: Use MetallicCard, MetallicButton, StatusIndicator, and .hu-input / .hu-select / .hu-textarea classes from src/styles/global.css.
- Restrictions: Preserve all existing pages and shared component contracts; verify npm run build and responsive layouts (375px, 768px, 1440px).
```

### 3.3 Template — Existing Page Modification

```text
# HACKUTSAV '27 – TARGETED PAGE MODIFICATION: [TARGET_PAGE_NAME]

Before coding, read DEVELOPMENT_RULES.md and DESIGN_SYSTEM.md.

Inspect [TARGET_FILE_PATH] and its direct dependencies ([DEPENDENCY_PATHS]) first.

## Requested Change
- Target section/feature: [EXACT_SECTION_OR_ELEMENT]
- Specific modification: [WHAT_TO_ADD_UPDATE_OR_FIX]
- Backend / state changes (if any): [API_OR_STATE_CHANGES]

## Strict Preservation Rules
- Modify ONLY [TARGET_FILE_PATH] and genuinely required supporting files.
- Do NOT redesign or regenerate the page, sidebar, header, GlobalBackground, or unrelated views.
- Maintain Obsidian Black / Crimson Burgundy / Metallic Cream Silver palette and Orbitron typography.
- Validate functionality on [TARGET_PAGE_NAME], confirm unrelated pages are untouched, and run npm run build.
```

### 3.4 Template — Component Modification

```text
# HACKUTSAV '27 – COMPONENT REFINEMENT: [COMPONENT_NAME]

Before coding, read DEVELOPMENT_RULES.md and DESIGN_SYSTEM.md.

Inspect src/components/[COMPONENT_NAME].tsx and all call sites before editing.

## Modification Specification
- Component: [COMPONENT_NAME]
- Behavioral / visual update: [EXACT_CHANGE_DESCRIPTION]
- Props compatibility: [PRESERVE_EXISTING_PROPS_OR_NEW_OPTIONAL_PROPS]

## Constraints
- Preserve existing public props and visual identity unless explicitly noted above.
- Avoid duplicating component logic or introducing non-design-system colors/fonts.
- Test every view consuming [COMPONENT_NAME] and verify npm run build passes with zero TypeScript errors.
```

### 3.5 Template — Animation Refinement

```text
# HACKUTSAV '27 – ANIMATION REFINEMENT: [ANIMATED_COMPONENT_NAME]

Before coding, read DEVELOPMENT_RULES.md and DESIGN_SYSTEM.md.

Inspect [ANIMATION_FILE_PATH] and [STYLES_FILE_PATH].

## Motion Requirements
- Target animation: [WAVE_PARTICLE_OR_RING_BEHAVIOR]
- Direction & physics: [DIRECTION_CONSTRAINTS_AND_EASING] (for circular HUD rings: clockwise-only, smooth exponential interpolation, stationary center content).
- Continuity & performance: Use deltaTime clamped <= 0.05s, avoid loop seams/restarts, pause/throttle when document.hidden, and honor prefers-reduced-motion.
- Transparency & layering: [BACKGROUND_VISIBILITY_AND_SLIT_GLASS_RULES].

## Preservation & Verification
- Do not modify surrounding dashboard cards, navigation, or unrelated layouts.
- Verify smooth 60fps behavior, zero layout shift, and clean npm run build.
```

### 3.6 Template — Responsive UI Refinement

```text
# HACKUTSAV '27 – RESPONSIVE REFINEMENT: [TARGET_VIEW_OR_BREAKPOINT]

Before coding, read DEVELOPMENT_RULES.md and DESIGN_SYSTEM.md.

Inspect [TARGET_LAYOUT_OR_CSS_FILES] for viewport widths [BREAKPOINTS_E_G_375_768_1024_1440].

## Layout Fixes Required
- Issue observed: [OVERFLOW_STACKING_OR_SPACING_ISSUE]
- Expected responsive behavior: [GRID_STACKING_DRAWER_OR_SCALING_RULE]

## Constraints
- Preserve desktop visual hierarchy and proportions; do not alter brand colors, Orbitron fonts, or component identity.
- Guarantee zero horizontal overflow (scrollWidth <= innerWidth) across mobile, tablet, laptop, and desktop.
- Verify affected views at each target breakpoint and confirm npm run build succeeds.
```
