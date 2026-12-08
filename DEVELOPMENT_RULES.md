# HACKUTSAV '27 — MANDATORY DEVELOPMENT & PAGE PROTECTION RULES

> **INTERNAL GOVERNANCE DOCUMENTATION.**
> These rules are binding on all human developers, Antigravity sessions, and other AI coding agents working anywhere in the HACKUTSAV '27 repository. Never expose or display these rules on the public website or participant dashboard.

---

## RULE 1: EXISTING PAGE PROTECTION

Existing pages must **never** be unnecessarily redesigned, regenerated, replaced, or modified.

Whenever a task requests a modification to a particular page:

1. Identify the **exact target page**.
2. Inspect its existing implementation thoroughly before planning edits.
3. Understand its direct dependencies (types, API calls, shared primitives, styles).
4. Modify **only** the requested page and genuinely necessary supporting components.
5. Preserve all unrelated existing pages (`DashboardOverview`, `TeamView`, `ProfileView`, `TicketView`, `PaymentView`, `ScheduleView`, `FoodScheduleView`, `AnnouncementsView`, `ContactView`, and any future Admin/Volunteer views).
6. Preserve existing layouts, colors, typography, animations, and functionality on every untouched page.
7. Never modify unrelated pages merely to make a requested change easier.

---

## RULE 2: STRICT MODIFICATION SCOPE

Before editing any file, complete this impact check:

1. Identify the exact requested modification.
2. List the specific files directly responsible for it.
3. Identify only genuinely necessary shared dependencies.
4. Avoid touching unrelated files.
5. Preserve all existing working functionality.

Prohibited actions:
- Regenerating the entire frontend when only one component or view needs modification.
- Replacing custom HackUtsav implementations with generic UI templates or Bootstrap/SaaS defaults.
- Refactoring unrelated modules opportunistically during a targeted bugfix or feature request.

---

## RULE 3: NO ACCIDENTAL DESIGN CHANGES

Coding agents and developers must **not** independently change any of the following unless explicitly instructed by the user/developer:

- Existing dashboard layouts and grid proportions.
- Existing page structures and card ordering.
- Brand colors (`#050506`, `#300009`, `#B5122A`, `#D8D2C5`, `#99969A`).
- Typography (`Orbitron` family, weight hierarchy, `tabular-nums` alignment).
- Global background animations (`src/components/GlobalBackground.tsx`).
- Circular motion behavior (`src/components/AnimatedMotionCircle.tsx`: clockwise-only rotation, mouse-proximity slowdown, stationary central safe zone, transparent slit-glass backing).
- Navigation structure (`src/components/DashboardSidebar.tsx`, `src/components/DashboardHeader.tsx`).
- Existing reusable components (`MetallicCard`, `MetallicButton`, `StatusIndicator`, `NotificationPanel`, `QRCodeMatrix`, `HudIcons`).
- Existing backend contracts and user interactions.

---

## RULE 4: SHARED DESIGN SYSTEM

- Every newly developed page or module **must** follow the permanent visual identity, tokens, and component contracts documented in [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md).
- Existing pages must retain their established appearance.
- **Never** introduce a second, conflicting design system, rogue color palette (especially blue, cyan, or purple gradients), or duplicate UI primitives.
- Approved permanent design updates must be synchronized into `DESIGN_SYSTEM.md` in the same change set, while keeping `DESIGN_SYSTEM.md` strictly out of the runtime UI.

---

## RULE 5: PRESERVE WORK FROM OTHER TEAMMATES

Before editing a shared repository:

1. Inspect the current Git working tree (`git status` / `git diff`, if Git is initialized).
2. Check for uncommitted changes made by other teammates or sessions.
3. **Never** overwrite another developer's work.
4. **Never** reset, discard, or revert unrelated changes.
5. **Never** delete existing files without explicit authorization.
6. Avoid modifying shared components (`MetallicCard`, `DashboardLayout`, `tokens.css`, `server/index.ts`, etc.) unless strictly required by the task.
7. **Conflict Protocol:** If another developer's changes conflict with the requested task, **stop immediately and report the conflict** rather than silently overwriting their work.

---

## RULE 6: VALIDATION

After any code or style modification:

1. Run relevant builds, typechecks, and tests (`npm run build` and relevant script/endpoint/UI checks).
2. Inspect the modified page or component directly.
3. Verify that the requested functionality works end-to-end (frontend + backend persistence where applicable).
4. Verify that unrelated pages and layouts remain unchanged and free of horizontal overflow.
5. Explicitly report every modified file in the final summary.
6. Explain any necessary changes that fell outside the original scope and why they were required.

---

## RULE 7: REQUIRED WORKFLOW FOR EVERY CODING AGENT

Every human contributor, Antigravity session, and AI coding agent **must** follow this exact sequence on every task:

1. **Read `DEVELOPMENT_RULES.md`** (this file).
2. **Read `DESIGN_SYSTEM.md`** for visual tokens, animation physics, and component contracts.
3. **Read `UI_PROMPT_LIBRARY.md`** when developing or modifying UI, using its reusable templates where applicable.
4. **Inspect the requested page/component** and its existing implementation in full context.
5. **Identify the exact modification scope** (and check Git working tree if applicable).
6. **Implement only the requested changes**, preserving unrelated pages and teammates' work.
7. **Validate the result** (build, typecheck, runtime/API/UI verification).
8. **Report modified files, verification results, and any issues.**

---

## RULE 8: INTERNAL DOCUMENTATION BOUNDARY

- `DESIGN_SYSTEM.md`, `UI_PROMPT_LIBRARY.md`, and `DEVELOPMENT_RULES.md` are **repository-level engineering documents only**.
- Never surface, import, render, or link these files inside the public website, participant dashboard, admin portal, or volunteer portal UI.
