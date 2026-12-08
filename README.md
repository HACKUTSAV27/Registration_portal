# Registration_portal — HACKUTSAV '27

Main portal which consists of dashboard, index, all other pages, and DB connection for **HACKUTSAV '27**, scheduled for **19 February 2027** (Participant, HACKCREW Volunteer, and Administrator Command Centers) built with React, TypeScript, Vite, and Express.

## Running Locally

```powershell
# Install dependencies
npm install

# Start development servers (Express API on :3001 + Vite HMR on :5173)
npm run dev

# Build production bundle & typecheck
npm run build

# Serve production build + API on http://localhost:3001
npm start
```

---

## Internal Engineering Documentation

> These files are internal repository references for developers and AI coding agents and are never exposed in the public website or participant UI.

- [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) — Permanent visual identity specification covering the Obsidian/Crimson/Metallic Cream Silver palette, Orbitron typography hierarchy, `GlobalBackground` canvas wave/particle behavior, `AnimatedMotionCircle` clockwise mouse-proximity physics, shared HUD components, and responsive standards.
- [UI_PROMPT_LIBRARY.md](./UI_PROMPT_LIBRARY.md) — Verbatim archive of original UI creation and refinement prompts recovered from this project, provenance audit of unavailable prompts, and reusable prompt templates for adding or refining pages, components, animations, and responsive layouts.
- [DEVELOPMENT_RULES.md](./DEVELOPMENT_RULES.md) — Mandatory engineering and page-protection rules governing modification scope, preservation of existing pages and teammates' work, validation requirements, and the required agent workflow.
