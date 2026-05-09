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

**Stack:** Tauri 2 + React 19 + Rust + Tailwind + Zustand + Monaco
**Storage:** Filesystem only — no database
**V1 IDE targets:** Claude Code, Claude Desktop, Cursor, Codex, Windsurf, VS Code+Copilot, Cline, RooCode

**Modular foundations baked into V1:**
- IDE adapter pattern (struct list, trivially extensible)
- Marketplace source trait (GitHub + skills.sh in V1)
- Typed `HubError` enum (no stringly-typed errors across IPC)
- `tracing` logs to file from day 1
- Per-skill `.skill-meta.json` (foundation for V2 update detection)
- Single `config.json` with logically separated sections (settings/scenarios/sources/projects)

---

## 2. Key Files

| File | Role |
|---|---|
| `docs/specs/2026-05-08-ai-ide-hub-spec.md` | **The spec.** Canonical V1 scope. ~330 lines. |
| `docs/plans/2026-05-08-v1-build-plan.md` | **The build plan.** 8 phases, exact commands. |
| `docs/v2-notes.md` | **V2 roadmap.** Features deferred from V1, with notes on which already have V1 architectural prep. |
| `HANDOFF.md` (this file) | Continuity log. Update at end of every session. |
| `docs/superpowers/specs/archive/2026-05-04-ai-ide-hub-design.ARCHIVED.md` | Old 1700-line spec. Archived 2026-05-08. Reference only. |

---

## 3. Decision History (summary)

| Date | Decision |
|---|---|
| 2026-05-04 | Original 1700-line spec (Tauri + Rust + SQLite + MCP supervisor + plugin SDK + eval harness + token optimizer + cloud sync) |
| 2026-05-08 | Scope reset to a focused one-page spec; old spec archived |
| 2026-05-08 | Added 4 small features back from old spec: URL import, conflict modal, ZIP export, Skills-Manager migration |
| 2026-05-08 | Researched 5 existing skills-manager apps on GitHub; added 4 features inspired by xingkongliang's app: scenarios, project workspaces, skills.sh source, enable/disable toggle |
| 2026-05-08 | Final pass: added modular architecture foundations (IDE/source traits, HubError enum, tracing logs, .skill-meta.json) and split V2 ideas into separate doc |

**Key insight from existing-app research:** xingkongliang/skills-manager (Tauri + React + Rust + SQLite, 26 stars, MIT, 15 IDE targets) is the closest existing app. Worth borrowing concepts, not forking — its SQLite + CLI + i18n bring back complexity we deliberately cut.

---

## 4. Data Model

```
{library_root}/              ← default ~/ai-skills/, configured in Settings
  {skill-name}/
    SKILL.md
    .skill-meta.json         ← source URL, commit hash, validation status
    assets/
      ...

{app_config_dir}/config.json      ← {settings, scenarios, marketplace_sources, migration_skipped}
{app_config_dir}/logs/hub.log     ← rotating tracing logs
```

No SQLite. Filesystem is the registry. Install status by `modified_at` comparison. Disabled skills live as `{name}.disabled/` (renamed folder).

---

## 5. Current State & Next Action

**Spec:** Written and approved (`docs/specs/2026-05-08-ai-ide-hub-spec.md`)
**Build plan:** Written (`docs/plans/2026-05-08-v1-build-plan.md` — 8 phases)
**V2 notes:** Written (`docs/v2-notes.md`)
**Source code:** Does not exist yet.

### Next action: Start Phase 0 of the build plan

```
cd "L:/Projects/Skills App/ai-ide-hub"
cargo install create-tauri-app   # if not already installed
cargo create-tauri-app .         # choose React + TypeScript
```

Then follow `docs/plans/2026-05-08-v1-build-plan.md` Phase 0 step by step. Phase 0 now includes setting up `HubError`, `tracing`, the `IdeAdapter` struct list, and the `MarketplaceSource` trait scaffolding — these are the foundations everything else builds on.

---

## 6. Out of Scope (do not add)

SQLite · keychain · MCP management · token optimizer · eval harness · plugin SDK · WASM · cloud sync · team workspaces · CLI · symlinks (V2) · update detection (V2) · diff view (V2) · private repo auth (V2)

V2 ideas with V1 prep already done are listed in `docs/v2-notes.md`. Don't build them in V1.

---

## 7. Git Log

```
e828e87  spec: add 4 recovered features from archived spec
d8d1c46  reset: replace 1700-line spec with focused one-page spec + build plan
(initial commit predating reset)
```

Update this section after each commit.

---

## 8. How to Continue

1. Read this file
2. Read `docs/specs/2026-05-08-ai-ide-hub-spec.md`
3. Skim `docs/v2-notes.md` so you know what's deferred and why
4. Check §5 above for current state and next action
5. Follow the build plan phase by phase
6. Update §5 and §7 of this file at end of each session
