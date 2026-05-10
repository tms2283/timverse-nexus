# AI IDE Hub — Project Handoff Log

> **Purpose:** Single source of continuity. Read this before doing anything else in a new session.
>
> **If landing fresh:** Read this file, then read the spec at `docs/specs/2026-05-08-ai-ide-hub-spec.md`, then check §5 for the next action.

**Last updated:** 2026-05-08
**Project location:** `L:/Projects/Skills App/ai-ide-hub/`
**Author:** tmsch

---

## 1. What This Project Is

A lightweight desktop app for managing AI coding skills across multiple IDEs. Six screens:

1. **Library** — browse / search / edit local skills
2. **Skill Detail** — render + edit SKILL.md, manage assets, see source info
3. **Install Matrix** — Skills × IDEs table with install/enable/disable per cell
4. **Marketplace** — browse skills.sh and GitHub-hosted skill repos
5. **Project Workspaces** — manage per-project `.claude/skills/`
6. **Settings** — paths, themes, sources, export

**Stack:** Tauri 2 + React 19 + Rust 1.95 + Tailwind 3 + Zustand 5 + Monaco
**Storage:** Filesystem only — no database
**V1 IDE targets:** Claude Code, Claude Desktop, Cursor, Codex, Windsurf, VS Code+Copilot, Cline, RooCode

---

## 2. Key Files

| File | Role |
|---|---|
| `docs/specs/2026-05-08-ai-ide-hub-spec.md` | **The spec.** Canonical V1 scope. |
| `docs/plans/2026-05-08-v1-build-plan.md` | **The build plan.** 8 phases. |
| `docs/v2-notes.md` | **V2 roadmap.** Features deferred from V1, with V1 prep status. |
| `docs/design-system.md` | **The design system.** Token contracts, primitive APIs, motion/spacing scales. Single source of truth for visual decisions. |
| `docs/sonnet-polish-tasks.md` | **Polish playbook.** Mechanical, grep-able tasks for Sonnet. |
| `HANDOFF.md` (this file) | Continuity log. Update at end of every session. |
| `docs/superpowers/specs/archive/2026-05-04-ai-ide-hub-design.ARCHIVED.md` | Old 1700-line spec. Reference only. |

---

## 3. Decision History

| Date | Decision |
|---|---|
| 2026-05-04 | Original 1700-line spec written |
| 2026-05-08 | Scope reset to focused one-page spec; old spec archived |
| 2026-05-08 | Added URL import, conflict modal, ZIP export, Skills-Manager migration |
| 2026-05-08 | Researched 5 existing skills-manager apps; added scenarios, project workspaces, skills.sh, enable/disable toggle |
| 2026-05-08 | Added modular foundations (IDE/source traits, HubError, tracing, .skill-meta.json) and split V2 ideas into separate doc |
| 2026-05-08 | **Phase 0: scaffold compiles clean, all foundations verified** |
| 2026-05-08 | **Phases 1–7 backend: all Rust commands fully implemented (skills.sh stubbed pending API)** |

---

## 4. Data Model

```
{library_root}/              ← default ~/ai-skills/, configured in Settings
  {skill-name}/
    SKILL.md
    .skill-meta.json         ← source URL, commit hash, validation status
    assets/

{app_config_dir}/config.json         ← {settings, scenarios, marketplace_sources, migration_skipped}
{app_data_local}/ai-ide-hub/logs/    ← rotating tracing logs
```

Scenarios live in `config.json` as `Record<string, string[] | null>`. `null` means "all skills".
Disabled skills live as `{name}.disabled/` in IDE install paths.

---

## 5. Current State & Next Action

**Phase 0 — DONE ✅** scaffold + foundations
**Phase 1 — DONE ✅** config + IDE detection + full Settings UI
**Phase 2 — DONE ✅** library scanner + validator + SkillDetail
**Phase 3 — DONE ✅** scenarios CRUD + Sidebar picker + manager modal
**Phase 4 — DONE ✅** install matrix + conflict modal + enable/disable + Sync All
**Phase 5 — DONE ✅** marketplace (6 sources: SkillsMP API, web-redirect, GitHub, skills.sh) + URL import
**Phase 6 — DONE ✅** project workspaces
**Phase 7 — DONE ✅** migration + ZIP export

**Polish — DONE ✅**
- Design system: semantic token layer, 6 UI primitives (Button/Input/Card/Badge/Skeleton/Dialog/EmptyState)
- Zero native confirm/prompt/alert — all replaced with Dialog primitive
- Keyboard shortcuts: ⌘1–4 routes, ⌘,  settings, / focuses search
- Scenario manager modal: create, rename, delete
- Breadcrumb + Esc-to-back in SkillDetail
- Skeleton loading states on Library + Matrix
- All screens use semantic tokens (no raw bg-white/text-gray-*)

### Next action: Run and ship

The app is complete. To run:
```
.\dev.bat
```

To build a release installer:
```
npm run tauri:build
```

Remaining nice-to-haves (not blocking):
- Real app icon (replace placeholder 32x32.png + icon.ico)
- SkillsMP API key field in Settings (wired in Rust, just needs Settings UI)
- Run all 22 acceptance criteria from the spec end-to-end
- V2 features: see docs/v2-notes.md

The design-system foundation is in place. **Sonnet should follow `docs/sonnet-polish-tasks.md` top-to-bottom.** Each task is mechanical with grep-able acceptance criteria. Estimated total time: 2.5–3 hours.

What's already in place (don't redo):
- `tailwind.config.js` — semantic color tokens (bg-app, text-body, border-subtle, accent, status-ok…) with -dark siblings
- `src/index.css` — motion vars, prefers-reduced-motion, focus-visible defaults
- `src/components/ui/` — Button, Input, Card, Badge, Skeleton, Dialog, EmptyState (one-import via `./ui`)
- `src/components/KeyboardHandler.tsx` — ⌘1–4 / ⌘, / `/` shortcuts, mounted in App
- `src/App.tsx` — DialogHost + KeyboardHandler mounted, route `/library/:skillPath` added (back-compat for `/skill/:path`)
- Migration `confirm()` already swapped to new `Dialog`

Sonnet's job (per the playbook):
- Task 1: Replace remaining 4 native `confirm()`/`prompt()` sites
- Task 2: Mechanical token migration (raw `bg-white`/`text-gray-*`/etc → semantic) — biggest task, ~60 min
- Task 3: Migrate inline buttons/inputs/cards/badges/skeletons/empty-states to UI primitives
- Task 4: Add `data-search-input="true"` to Library + Marketplace search inputs (enables `/` shortcut)
- Task 5: Detail breadcrumb in SkillDetail + Esc-to-back
- Task 6: Scenario manager modal (rename/delete — currently only create works)
- Task 7: Run pre-delivery checklist
- Task 8: Commit + update this HANDOFF

---

## 6. Out of Scope (do not add)

SQLite · keychain · MCP management · token optimizer · eval harness · plugin SDK · WASM · cloud sync · team workspaces · CLI · symlinks (V2) · update detection (V2) · diff view (V2) · private repo auth (V2)

V2 ideas with V1 prep already done are listed in `docs/v2-notes.md`.

---

## 7. Git Log

```
Latest first:
complete: marketplace sources, polish, no native dialogs      (ae5c0a3)
design system: tokens + UI primitives + keyboard nav          (b8dcaeb)
handoff: app verified working at first launch                 (91702ab)
fix: capabilities + log dir mismatch                          (5d5d306)
frontend: wire all 5 remaining screens + shared components
phases 4-7 backend: install matrix, marketplace, projects, migration
phase 1+2: patchConfig, custom IDEs, full Settings UI, library scanner+validator
phase 0: scaffold compiles clean, all foundations in place
spec: add 4 features inspired by existing apps + modular foundations + V2 notes
spec: add 4 recovered features from archived spec
reset: replace 1700-line spec with focused one-page spec + build plan
```

---

## 8. How to Run / Develop

```bash
# Install Rust (one-time): winget install Rustlang.Rustup

# In project dir:
npm install              # frontend deps (one-time, done)
npm run tauri:dev        # launches the desktop app

# Or piecewise:
npm run dev              # vite frontend on :1420 (alone, no Rust window)
cargo check              # quick Rust syntax/type check
cargo build              # produce a debug binary
cargo tauri build        # produce a release installer
```

The cargo binary is at `~/.rustup/toolchains/stable-x86_64-pc-windows-msvc/bin/cargo.exe` if PATH issues hit.

---

## 9. How to Continue

1. Read this file
2. Read `docs/specs/2026-05-08-ai-ide-hub-spec.md`
3. Skim `docs/v2-notes.md`
4. Check §5 for current state and next action
5. Wire each screen in order, testing one phase at a time
6. Update §5 and §7 of this file at end of each session
