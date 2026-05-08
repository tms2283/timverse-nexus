# AI IDE Hub — Project Handoff Log

> **Purpose:** Single source of continuity. Read this before doing anything else in a new session.
>
> **If landing fresh:** Read this file, then read the spec at `docs/specs/2026-05-08-ai-ide-hub-spec.md`, then check §5 for the next action.

**Last updated:** 2026-05-08  
**Project location:** `L:/Projects/Skills App/ai-ide-hub/`  
**Author:** tmsch

---

## 1. What This Project Is

A lightweight desktop app for managing AI coding skills across multiple IDEs. Core jobs:

1. **Browse & discover** skills (local library + remote marketplaces)
2. **Registry** — know what's installed where via an Install Matrix
3. **Sync** — keep all IDEs up to date with the library version of each skill

**Stack:** Tauri 2 + React 19 + Rust + Tailwind + Zustand + Monaco  
**Storage:** Filesystem only — no database  
**V1 IDE targets:** Claude Code, Claude Desktop, Cursor, Codex, Windsurf, VS Code+Copilot, Cline, RooCode

---

## 2. Key Files

| File | Role |
|---|---|
| `docs/specs/2026-05-08-ai-ide-hub-spec.md` | **The spec.** Canonical V1 scope. ~120 lines. |
| `docs/plans/2026-05-08-v1-build-plan.md` | **The build plan.** Phase-by-phase tasks with exact commands. |
| `HANDOFF.md` (this file) | Continuity log. Update at end of every session. |
| `docs/superpowers/specs/archive/2026-05-04-ai-ide-hub-design.ARCHIVED.md` | Old 1700-line spec. Archived 2026-05-08. Do not reference. |

---

## 3. Decision History (summary)

| Date | Decision |
|---|---|
| 2026-05-04 | Original 1700-line spec written (Tauri + Rust + SQLite + MCP supervisor + plugin SDK + eval harness + token optimizer + cloud sync) |
| 2026-05-08 | Scope reset. Original spec recognized as over-engineered for actual need. New one-page spec written. Old spec archived. |

**Why the reset:** The actual problem is "copy skill files to IDE directories and provide a UI to manage them." Codex solved the install part in ~30 seconds with a script. The 1700-line spec was solving ~10 other problems nobody asked for. The new spec solves exactly the three things the user wants.

---

## 4. Data Model

```
{library_root}/              ← default ~/ai-skills/, configured in Settings
  {skill-name}/
    SKILL.md
    assets/
      ...

{app_config_dir}/config.json
```

No SQLite. The filesystem is the registry. Install status = compare `modified_at` timestamps.

---

## 5. Current State & Next Action

**Spec:** Written and approved (`docs/specs/2026-05-08-ai-ide-hub-spec.md`)  
**Build plan:** Written (`docs/plans/2026-05-08-v1-build-plan.md`)  
**Source code:** Does not exist yet.

### Next action: Start Phase 0 of the build plan

```
cd "L:/Projects/Skills App/ai-ide-hub"
cargo install create-tauri-app   # if not already installed
cargo create-tauri-app .         # choose React + TypeScript
```

Then follow `docs/plans/2026-05-08-v1-build-plan.md` Phase 0 step by step.

---

## 6. Screens (summary)

1. **Library** — Browse/search local skills, create new ones
2. **Skill Detail** — Render + edit SKILL.md, manage assets
3. **Install Matrix** — Skills × IDEs table with ✓/⚠/✗ status, Sync All button
4. **Marketplace** — Browse GitHub-hosted skill repos, preview + download
5. **Settings** — Library path, IDE paths, marketplace sources

---

## 7. Out of Scope (do not add)

SQLite · keychain · MCP management · token optimizer · eval harness · plugin SDK · WASM · cloud sync · team workspaces · symlinks (V2) · private repo auth (V2)

---

## 8. Git Log

```
(no commits yet — source scaffold not started)
```

Update this section after each commit.

---

## 9. How to Continue

1. Read this file
2. Read `docs/specs/2026-05-08-ai-ide-hub-spec.md`
3. Check §5 above for current state and next action
4. Follow the build plan phase by phase
5. Update this file's §8 git log and §5 current state at the end of each session
