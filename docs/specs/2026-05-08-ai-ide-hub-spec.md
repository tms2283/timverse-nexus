# AI IDE Hub — V1 Spec

**Status:** Approved  
**Date:** 2026-05-08  
**Replaces:** `docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md` (archived)

---

## What It Is

A lightweight desktop app for managing AI coding skills across multiple IDEs. It keeps a local library of skills, auto-detects which IDEs you have installed, lets you browse/install skills from public marketplaces, and gives you a single place to view, edit, and sync everything.

---

## Stack

| Layer | Choice | Reason |
|---|---|---|
| App shell | Tauri 2 | Native filesystem access, cross-platform, small binary |
| Frontend | React 19 + Tailwind | Familiar, no exotic state management needed |
| Backend | Rust (Tauri commands) | File I/O, hashing, HTTP calls |
| Storage | Filesystem only | The folder structure *is* the database |
| State | Zustand (frontend) | Simple, no Redux overhead |

No SQLite. No keychain. No WASM plugin SDK. No process supervisor.

---

## Data Model

```
{library_root}/                    ← user-configured, default ~/ai-skills/
  {skill-name}/
    SKILL.md                       ← the skill definition
    assets/                        ← optional reference files
      example.md
      reference.pdf
      ...

{config_dir}/config.json           ← app config (library path, IDE overrides, marketplace sources)
```

`config.json` structure:
```json
{
  "library_path": "~/ai-skills",
  "ide_overrides": {
    "cursor": "/custom/path/if/nonstandard"
  },
  "marketplace_sources": [
    { "name": "Anthropic Public", "repo": "anthropics/claude-skills", "branch": "main" }
  ]
}
```

---

## IDE Detection

On startup, check known paths. No registry scanning. No process detection.

| IDE | Detection paths (checked in order) |
|---|---|
| Claude Code | `~/.claude/skills/`, `~/.claude/commands/` |
| Claude Desktop | `~/.config/claude-desktop/skills/` |
| Cursor | `~/.cursor/rules/` |
| Codex | `~/.codex/` |
| Windsurf | `~/.windsurf/rules/` |
| VS Code + Copilot | `~/.vscode/` (check for Copilot extension) |
| Cline | `~/.vscode/extensions/cline*/` |
| RooCode | `~/.roo/` |

If a path exists → IDE is detected and shown in the matrix. If not → hidden unless manually added in Settings.

---

## Screens (5 total)

### 1. Library
- List/grid of all skill folders in `{library_root}`
- Search by name, plus a URL import field (paste any GitHub repo URL to add directly)
- Filter by tag (parsed from SKILL.md frontmatter if present)
- "New Skill" button → creates folder + blank SKILL.md
- Click a skill → Skill Detail

### 2. Skill Detail
- Renders SKILL.md as markdown
- Lists all files in `assets/` with size and type
- "Edit" button → opens SKILL.md in an inline Monaco text editor
- "Edit Asset" → opens asset file in Monaco (text files only)
- "Add Asset" → file picker, copies into `assets/`
- Shows install status per detected IDE (installed / outdated / not installed)
- "Install to All" button

### 3. Install Matrix
- Table: rows = skills, columns = detected IDEs
- Cell states: ✓ Installed + current, ⚠ Outdated (library newer), ✗ Not installed
- Click any cell → install or update that skill for that IDE
- "Sync All" button → brings every IDE fully up to date
- Staleness = compare `modified_at` of library copy vs installed copy

### 4. Marketplace
- Left panel: configured marketplace sources (GitHub repos)
- Browsing: fetch repo tree via GitHub API, display skill folders
- Preview: click a skill → fetch and render its SKILL.md (no local copy yet)
- "Add to Library" → downloads the skill folder into `{library_root}`
- After download → optionally prompt "Install to IDEs now?"
- Add/remove sources in Settings

### 5. Settings
- Library path (folder picker)
- Detected IDEs list (read-only, with manual override path per IDE)
- Add undetected IDE manually (name + install path)
- Marketplace sources (add/remove GitHub repo URLs)
- "Re-scan IDEs" button
- "Export Library as ZIP" button → zips the entire library folder to Downloads

---

## URL Import

From the Library search bar, the user can paste a GitHub URL instead of a search term. Supported patterns:

| Pattern | Example |
|---|---|
| `https://github.com/{user}/{repo}` | `https://github.com/obra/superpowers` |
| `https://github.com/{user}/{repo}/tree/{ref}` | `.../tree/v5.0.7` |
| `https://raw.githubusercontent.com/.../SKILL.md` | direct file link |

**Pipeline:** shallow clone (or raw download) → look for `SKILL.md` at repo root → copy folder into library → show Skill Detail. If no `SKILL.md` is found, show an error. Same code path as "Add to Library" from Marketplace.

---

## Install Conflict Handling

Before copying a skill to an IDE's install path, check whether a file already exists there from a *different* skill (same filename, different source folder). If a collision is detected, show a simple modal:

- **Replace** — overwrite with the incoming skill
- **Keep existing** — skip this IDE for this install
- **Rename incoming** — user types an alternate folder name, then install proceeds

Applies to both single-cell installs and Sync All (Sync All pauses at the first conflict and waits for user input before continuing).

---

## Skills-Manager Migration

On first launch, check for an existing Skills-Manager installation:
- Windows: `%LOCALAPPDATA%\Programs\skills-manager\`
- macOS: `~/.skills-manager/`

If found, show a one-time prompt: "We found an existing Skills-Manager installation. Would you like to import your skills into the library?"

- "Import" → scan Skills-Manager's known skill folders, copy any folder containing a `SKILL.md` into `{library_root}`. Does not uninstall or modify Skills-Manager.
- "Skip" → dismissed permanently (stored in config.json as `"migration_skipped": true`).
- If Skills-Manager's folder structure is unreadable, fall back to a manual folder picker: "Point us at your skills folder."

---

## Backend Commands (Rust/Tauri)

| Command | What it does |
|---|---|
| `scan_library()` | Walk library root, return list of `{ name, path, modified_at, has_assets }` |
| `read_skill(path)` | Return raw SKILL.md text + asset file list |
| `write_skill(path, content)` | Write SKILL.md text to disk |
| `detect_ides()` | Check known paths, return detected IDEs with resolved install paths |
| `get_install_status(skill, ides)` | For each IDE, compare library copy vs installed copy by modified_at |
| `install_skill(skill, ide)` | Copy skill folder to IDE's install path; return conflict info if collision detected |
| `sync_all()` | install_skill for every outdated or missing cell; pause and return conflict if one is hit |
| `fetch_marketplace(repo, branch)` | GitHub API: GET /repos/{owner}/{repo}/git/trees/{branch}?recursive=1 |
| `download_skill(repo, skill_path)` | Download SKILL.md + assets/ folder from GitHub into library |
| `import_from_url(url)` | Clone/download a GitHub URL into library; same as download_skill but accepts freeform URL |
| `export_library_zip(dest_path)` | Zip `{library_root}` to dest_path using the `zip` crate |
| `check_skills_manager()` | Check known SM install paths; return found path or null |
| `import_skills_manager(path)` | Scan path for SKILL.md folders, copy into library |
| `read_config()` / `write_config()` | Read/write config.json |

Total estimated Rust: ~400 lines across these commands.

---

## What's Explicitly Out of Scope (V1)

- SQLite or any database
- OS keychain / secrets management
- MCP server management
- Token optimizer
- Eval harnesses
- Plugin/extension SDK
- Cloud sync
- Team workspaces
- Auto-improvement loops
- CLI
- Symlink support (copy only in V1; symlinks are a V2 option)
- Authentication for private marketplace repos (V2)

---

## Acceptance Criteria

1. App launches and detects at least Claude Code and Cursor on a standard install
2. All skills in the library folder appear in the Library screen within 1 second
3. SKILL.md renders correctly as markdown in Skill Detail
4. Inline editor saves changes to disk
5. Install Matrix accurately reflects installed/outdated/missing state
6. "Sync All" installs or updates every skill for every detected IDE
7. Marketplace browses a configured GitHub repo and renders skill previews
8. "Add to Library" downloads a marketplace skill correctly
9. Settings: library path change reloads Library screen
10. Settings: manually added IDE appears in the Install Matrix
11. App ships as a single installer (`.msi` Windows, `.dmg` macOS, `.AppImage` Linux)
12. Light mode and dark mode both work
13. URL import: pasting a valid GitHub URL into the Library search bar downloads and adds the skill
14. Conflict modal appears and all three resolution options work correctly
15. Export ZIP: produces a valid archive of the library folder in Downloads
16. Skills-Manager migration: detects an existing install and imports skills correctly

---

*End of spec.*
