# AI IDE Hub

**One library for your AI coding skills, synced to every IDE you use.**

AI coding assistants (Claude Code, Cursor, Windsurf, Codex CLI, Gemini CLI, Copilot, Cline and others) each read "skills", rules or instruction files from their own folder, in their own place on disk. Once you use more than one, keeping those files in sync by hand gets messy fast. AI IDE Hub is a small native desktop app that keeps a single local library of `SKILL.md` skills, detects which IDEs are installed, and installs, updates, enables or disables each skill per IDE from one screen.

Built with **Tauri 2 · Rust · React 19 · TypeScript · Tailwind · Zustand**. No database, no account, no telemetry. The folder structure is the data model.

---

## Features

| Screen | What it does |
|---|---|
| **Library** | Browse, search and edit local skills. Monaco editor for `SKILL.md`, asset management, frontmatter validation |
| **Install Matrix** | Skills × IDEs grid with per-cell status (`current` · `outdated` · `disabled` · `missing`) and one-click install / enable / disable |
| **Sync All** | Plans every missing or outdated (skill, IDE) pair and installs them one at a time, pausing for the user when a *different* skill already occupies the target folder |
| **Marketplace** | Search and import skills from skills.sh, SkillsMP, any GitHub repo, or a direct URL, with preview before download |
| **Scenarios** | Named skill sets ("Work", "Focus") that control which skills Sync All pushes |
| **Projects** | Pull skills into a project's `.claude/skills/` folder, or push project skills back into the library |
| **Settings** | Library path, per-IDE path overrides, custom IDEs, theme, ZIP export of the whole library, one-time import from Skills-Manager |

**Detected IDEs (11):** Claude Code, Claude Desktop, Cursor, Windsurf, Codex CLI, Gemini CLI, VS Code + Copilot, Cline, RooCode, Antigravity, Hermes. You can also add custom IDEs.

## Architecture

```
src/                     React 19 frontend
  routes/                Library · SkillDetail · Matrix · Marketplace · Projects · Settings · Help
  store/                 Zustand store (single source of UI state)
  lib/invoke.ts          Typed wrappers around every Tauri command
src-tauri/src/           Rust backend (~3k lines, 40+ Tauri commands)
  ides.rs                IdeAdapter table + detection (one struct per IDE)
  install.rs             Status calculation, conflict-aware atomic install, enable/disable, sync planning
  library.rs             Skill scanning, frontmatter parsing, validation
  marketplace/           MarketplaceSource trait + skills.sh / SkillsMP / GitHub / URL / web sources
  projects.rs            Per-project skill workspaces
  migration.rs           Skills-Manager import + ZIP export
  error.rs               Typed HubError enum, serialized to the frontend as structured errors
```

Design decisions worth calling out:

- **Adapters, not branches.** Supporting a new IDE means adding one `IdeAdapter` struct. Supporting a new marketplace means implementing the `MarketplaceSource` trait. Core logic doesn't change.
- **Atomic installs.** A skill is copied to a hidden sibling temp folder, then swapped into place, so a failed copy never leaves a half-written skill in an IDE's folder.
- **Identity by frontmatter `name:`, not content.** An outdated copy of *your* skill is an update. A different skill at the same path is a conflict, and the user decides whether to rename, replace or skip.
- **Soft disable.** Disabling renames `skill/` → `skill.disabled/`, which is reversible, idempotent, and refuses to overwrite if both copies somehow exist.
- **Plan in Rust, drive from the UI.** `plan_sync` returns a task list and the frontend runs it, so conflicts can round-trip through a modal and progress is reported per task.

Full design: [`docs/specs/2026-05-08-ai-ide-hub-spec.md`](docs/specs/2026-05-08-ai-ide-hub-spec.md) · V2 roadmap: [`docs/v2-notes.md`](docs/v2-notes.md)

## Run it

Prerequisites: Node 20+, Rust (stable), and the [Tauri 2 system dependencies](https://v2.tauri.app/start/prerequisites/) for your OS.

```bash
npm install
npm run tauri:dev      # run the desktop app with hot reload
npm run tauri:build    # produce a native installer in src-tauri/target/release/bundle
```

Tests:

```bash
cd src-tauri && cargo test   # install / conflict / enable-disable / sync-planning tests
npm run build                # TypeScript type-check + production frontend build
```

## Status

V1 feature-complete (all six screens, 11 IDE adapters, 5 marketplace sources, ZIP export). Planned for V2: symlink install mode, update detection from `.skill-meta.json` source commits, and format translators for IDEs that use `.cursorrules` / `AGENTS.md`.
