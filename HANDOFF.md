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
| `docs/plans/2026-05-08-v1-build-plan.md` | **The build plan.** 8 phases, exact commands. |
| `docs/v2-notes.md` | **V2 roadmap.** Features deferred from V1, with V1 prep status. |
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
| 2026-05-08 | **Phase 0 complete: scaffold compiles clean, all foundations verified** |

---

## 4. Data Model

```
{library_root}/              ← default ~/ai-skills/, configured in Settings
  {skill-name}/
    SKILL.md
    .skill-meta.json         ← source URL, commit hash, validation status
    assets/

{app_config_dir}/config.json      ← {settings, scenarios, marketplace_sources, migration_skipped}
{app_data_local}/ai-ide-hub/logs/hub.log     ← rotating tracing logs
```

No SQLite. Filesystem is the registry. Disabled skills live as `{name}.disabled/` (renamed folder).

---

## 5. Current State & Next Action

**Phase 0 — DONE ✅**
- Scaffold compiles clean (`cargo check`: 0 warnings, 0 errors, 1.05s)
- 6 routes navigable
- All 32 Tauri commands registered (Phase 1 implemented; Phase 2+ stubs that log + return defaults)
- Foundation architecture in place: typed `HubError`, `IdeAdapter` list, `MarketplaceSource` trait with async_trait + Box<dyn> dispatch
- tracing wired to `app_data_local/ai-ide-hub/logs/hub.log`
- Placeholder icons generated

**Phase 1 — IN PROGRESS**
Backend done in Phase 0. Frontend wiring needed:
- Settings: theme picker writes to config (not just local state) ← needs persistence
- Settings: library path folder picker integration
- Settings: re-scan IDEs button wired
- Settings: per-IDE override path inputs
- Settings: marketplace sources add/remove/toggle UI
- Store refactor: `patchConfig` pattern with optimistic update + rollback

### Next action: Continue Phase 1 wiring (frontend)

Architectural decision points to keep in mind:
- Single source of truth: `config` in Zustand. Theme reads from `config.settings.theme`, not separate state.
- Optimistic update pattern: edit → mutate config → write to disk → rollback on error.
- No save button — every change persists immediately.

---

## 6. Out of Scope (do not add)

SQLite · keychain · MCP management · token optimizer · eval harness · plugin SDK · WASM · cloud sync · team workspaces · CLI · symlinks (V2) · update detection (V2) · diff view (V2) · private repo auth (V2)

V2 ideas with V1 prep already done are listed in `docs/v2-notes.md`.

---

## 7. Git Log

```
Latest first:
phase 0: scaffold compiles clean, all foundations in place      (Phase 0 done)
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
5. Follow the build plan phase by phase
6. Update §5 and §7 of this file at end of each session
