# AI IDE Hub — V1 Spec

**Status:** Approved
**Date:** 2026-05-08
**Replaces:** `docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md` (archived)
**Companion:** `docs/v2-notes.md` (V2 roadmap with V1 foundation hooks)

---

## What It Is

A lightweight desktop app for managing AI coding skills across multiple IDEs. It keeps a local library of skills, auto-detects which IDEs you have installed, lets you browse and install skills from public marketplaces, and gives you a single place to view, edit, organize, and sync everything.

---

## Stack

| Layer | Choice | Reason |
|---|---|---|
| App shell | Tauri 2 | Native filesystem access, cross-platform, small binary |
| Frontend | React 19 + Tailwind | Familiar, no exotic state management needed |
| Backend | Rust (Tauri commands) | File I/O, hashing, HTTP calls |
| Storage | Filesystem only | The folder structure *is* the database |
| State | Zustand (frontend) | Simple, no Redux overhead |
| Logging | `tracing` crate | Structured logs to file in `app_data_dir/logs/` |

No SQLite. No keychain. No WASM plugin SDK. No process supervisor. No CLI.

---

## Modular Architecture (V1 Foundation)

These patterns cost almost nothing in V1 (a trait is 5–10 lines vs. a hardcoded match) and are what make V2 features cleanly extensible.

### IDE adapter pattern

```rust
pub struct IdeAdapter {
    pub id: &'static str,
    pub name: &'static str,
    pub candidate_paths: Vec<PathBuf>,    // checked in order at detection
    pub skills_subdir: &'static str,      // e.g. "skills" or "rules"
    pub format: SkillFormat,              // SkillMd | CursorRules | AgentsMd | Custom(fn)
}

pub enum SkillFormat {
    SkillMd,                              // default — Claude-native SKILL.md
    CursorRules,                          // .cursorrules format
    AgentsMd,                             // AGENTS.md format
    Custom(fn(&Skill) -> AdaptedSkill),   // future-proofing for V2 translators
}
```

V1 ships ~8 hardcoded `IdeAdapter` structs, all with `format: SkillMd`. Adding a new IDE in V2 (or by a user contribution) means adding one struct to the list. No core logic changes.

### Marketplace source trait

```rust
pub trait MarketplaceSource: Send + Sync {
    fn id(&self) -> &str;
    fn name(&self) -> &str;
    async fn list_skills(&self) -> Result<Vec<MarketplaceSkill>, HubError>;
    async fn fetch_preview(&self, skill_path: &str) -> Result<String, HubError>;
    async fn download(&self, skill_path: &str, dest: &Path) -> Result<(), HubError>;
}
```

V1 ships two implementations: `GitHubRepoSource` (any GitHub repo) and `SkillsShSource` (skills.sh API). Adding a new source in V2 (Gist, GitLab, local folder, private registry) means implementing the trait. No core logic changes.

### Typed error enum

```rust
pub enum HubError {
    NotFound(String),
    InvalidPath(String),
    PermissionDenied(String),
    ConflictDetected(ConflictInfo),
    NetworkError(String),
    InvalidManifest(String),
    Io(std::io::Error),
    Git(String),
    Other(String),
}
```

All Tauri commands return `Result<T, HubError>`. Frontend gets structured errors, not stringly-typed ones.

### Config sections (logically separate, physically one file in V1)

The single `config.json` holds these top-level keys, each independently managed:
- `settings` — library path, theme, ide overrides, default scenario, etc.
- `scenarios` — named skill sets (see §Scenarios)
- `marketplace_sources` — array of source configs
- `migration_skipped` — boolean flag

In V2 these can become separate files (`settings.json`, `scenarios.json`, etc.) without changing any logic, because each is read/written independently.

---

## Data Model

```
{library_root}/                    ← user-configured, default ~/ai-skills/
  {skill-name}/
    SKILL.md                       ← the skill definition
    .skill-meta.json               ← source metadata (auto-managed, see below)
    assets/                        ← optional reference files
      example.md
      reference.pdf
      ...

{config_dir}/config.json           ← single config file with logical sections
{config_dir}/logs/hub.log          ← rotating log file (tracing)
```

**`.skill-meta.json` (auto-written on import, foundation for V2 update detection):**
```json
{
  "source_type": "github" | "skillssh" | "url" | "local",
  "source_url": "https://github.com/obra/superpowers",
  "source_ref": "main",
  "source_commit": "abc123...",
  "imported_at": "2026-05-08T12:00:00Z",
  "validation_status": "ok" | "warning" | "error",
  "validation_messages": []
}
```

V1 only writes this file and uses it to display source info; V2 uses it for update detection and diffs.

**`config.json` structure:**
```json
{
  "settings": {
    "library_path": "~/ai-skills",
    "theme": "system",
    "default_scenario": "All Skills",
    "ide_overrides": { "cursor": "/custom/path" }
  },
  "scenarios": {
    "All Skills": null,
    "Work": ["code-review", "test-writer", "doc-writer"],
    "Focus": ["code-review"]
  },
  "marketplace_sources": [
    { "type": "skillssh", "name": "skills.sh", "enabled": true },
    { "type": "github", "name": "Anthropic Public", "repo": "anthropics/claude-skills", "branch": "main" }
  ],
  "migration_skipped": false
}
```

A `scenario` value of `null` means "all skills enabled" (default scenario).

---

## IDE Detection

| IDE | Detection paths (checked in order) | Skills subdir |
|---|---|---|
| Claude Code | `~/.claude/` | `skills/` |
| Claude Desktop | `~/.config/claude-desktop/` | `skills/` |
| Cursor | `~/.cursor/` | `rules/` |
| Codex | `~/.codex/` | (root) |
| Windsurf | `~/.windsurf/` | `rules/` |
| VS Code + Copilot | `~/.vscode/` | (extension-specific) |
| Cline | `~/.vscode/extensions/cline*/` | (extension data) |
| RooCode | `~/.roo/` | (root) |

Detection: if the parent path exists, the IDE is detected. The full skills install path = `parent + skills_subdir`.

---

## Scenarios

A **scenario** is a named saved set of enabled skills. Switching scenarios changes which skills are active for sync, without installing or uninstalling anything.

**Behavior:**
- A "scenario" is just a key in `config.json` mapping a name → array of skill names (or `null` for "all")
- The active scenario is stored in `settings.default_scenario`
- The Library and Install Matrix screens both filter visible skills by the active scenario
- "Sync All" only syncs skills in the active scenario
- Scenario picker lives in the top bar (always visible) — switching is one click

**Built-in default:** "All Skills" (value: `null`) is always present and cannot be deleted. New users see this active by default.

**CRUD:**
- Create: top bar → "New Scenario" → name input → starts empty
- Rename / delete: scenario manager modal (gear icon next to picker)
- Add/remove skills: from any skill card, click "Add to scenario..." → multiselect of scenarios

**No database needed:** the entire scenarios system is one config.json key.

---

## Enable/Disable Toggle (Soft Install)

In addition to "installed" vs "not installed," each (skill, IDE) pair can be **enabled** or **disabled**.

**Why:** Sometimes you want a skill present in an IDE's folder but not active right now (testing alternatives, temporary disable, A/B compare).

**Mechanism:** A disabled skill is renamed from `{skill_name}/` to `{skill_name}.disabled/` at the install path. Most IDEs ignore folders with non-standard names. Re-enabling renames it back.

**UI:**
- Install Matrix cells get a 4th state: ⏸ Disabled
- Each cell has a context menu: Install / Update / Disable / Enable / Uninstall
- Bulk action: select multiple cells → "Disable selected"

---

## Project Workspaces

Claude Code (and some others) support both global skills (`~/.claude/skills/`) and project-local skills (`<project>/.claude/skills/`). Project Workspaces is a tab dedicated to managing the project-local kind.

**Screen:**
- List of detected project workspaces (folders the user has registered)
- Each entry shows: project path, count of project-local skills, last sync time
- Click a project → detail view: list of project-local skills, with a "push to library" / "pull from library" action per skill
- "Add Project" button → folder picker → registers it (stored in config.json under `settings.projects`)

**Operations:**
- **Pull from library** → copy a library skill into the project's local skills folder
- **Push to library** → copy a project skill back into the central library
- **Diff** (V2) → show what's different between the project copy and the library copy

**Storage:** Project list lives in `config.json` under `settings.projects` (array of `{name, path, registered_at}`).

V1 ships pull and push as one-direction copy actions. Two-way diff/merge is V2.

---

## Screens (6 total)

### 1. Library
- Top bar: scenario picker (active scenario name + dropdown), search/URL input, "New Skill" button
- Search bar accepts a name search OR a GitHub URL (auto-detected by `https://` prefix)
- Card grid: skills filtered by the active scenario
- Each card: name, tag pills, asset count, modified date, source-type badge, validation badge (✓ / ⚠ / ✗)
- Click card → Skill Detail

### 2. Skill Detail
- Renders SKILL.md as markdown
- Source info banner: shows where this skill came from (from `.skill-meta.json`)
- Lists files in `assets/` with size and type
- "Edit" button → Monaco editor for SKILL.md
- "Edit Asset" → Monaco for any text asset
- "Add Asset" → file picker, copies into `assets/`
- Per-IDE install/enable status (✓ / ⏸ / ⚠ / ✗) with one-click action
- "Add to scenario..." multiselect

### 3. Install Matrix
- Top bar: scenario picker (matches Library), "Sync All" button
- Table: rows = skills in active scenario, columns = detected IDEs
- Cells: ✓ Current / ⚠ Outdated / ⏸ Disabled / ✗ Missing
- Click cell → install / update; right-click or context menu → Disable / Enable / Uninstall
- "Sync All" installs/updates every Missing or Outdated cell in the active scenario; pauses on conflict

### 4. Marketplace
- Source picker (left panel): all configured marketplace sources, with toggle to enable/disable
- Browse the active source: skill list with name, description, has_assets indicator
- Click skill → preview pane: rendered SKILL.md
- "Add to Library" → downloads and writes `.skill-meta.json`

### 5. Project Workspaces
- List of registered projects with skill counts
- Click project → detail: project's local skills, push/pull actions
- "Add Project" button (folder picker)

### 6. Settings
- Library path (folder picker)
- Theme (light / dark / system)
- Default scenario
- Detected IDEs list (read-only) + manual override input per IDE
- Add undetected IDE manually
- Marketplace sources list (add / remove / enable / disable)
- "Re-scan IDEs" button
- "Export Library as ZIP" button
- "Open log file" link (opens hub.log in default text editor)

---

## URL Import

From the Library search bar, paste a GitHub URL instead of a search term. Supported patterns:

| Pattern | Example |
|---|---|
| `https://github.com/{user}/{repo}` | `https://github.com/obra/superpowers` |
| `https://github.com/{user}/{repo}/tree/{ref}` | `.../tree/v5.0.7` |
| `https://raw.githubusercontent.com/.../SKILL.md` | direct file link |

**Pipeline:** shallow clone → look for `SKILL.md` at root → copy folder into library → write `.skill-meta.json` with source info → show Skill Detail. If no `SKILL.md` is found, show an error.

---

## Install Conflict Handling

Before copying a skill to an IDE's install path, check whether a folder already exists there from a *different* skill. If a collision is detected, show a modal:
- **Replace** — overwrite with the incoming skill
- **Keep existing** — skip this IDE for this install
- **Rename incoming** — user types an alternate folder name, then install proceeds

`Sync All` pauses at the first conflict and waits for input before continuing.

---

## Skill Validator

Runs on every Library scan. Each skill gets a status:
- **✓ ok** — has SKILL.md with valid frontmatter (name, description present)
- **⚠ warning** — has SKILL.md but missing recommended fields (description, etc.)
- **✗ error** — missing SKILL.md, malformed frontmatter, or required name/description fields absent

Status is shown as a colored dot on each library card and in detail view. Validation messages are stored in `.skill-meta.json` for inspection.

---

## Skills-Manager Migration

On first launch, check known Skills-Manager paths:
- Windows: `%LOCALAPPDATA%\Programs\skills-manager\`, `%USERPROFILE%\.skills-manager\`
- macOS: `~/.skills-manager/`
- Linux: `~/.skills-manager/`

If found, show a one-time prompt: "We found an existing Skills-Manager installation. Would you like to import your skills into the library?"

- "Import" → scan known skill folders, copy any folder containing `SKILL.md` into `{library_root}`, write `.skill-meta.json` with `source_type: "local"`
- "Skip" → dismissed permanently (`migration_skipped: true` in config.json)
- Fallback: folder picker if Skills-Manager structure is unreadable

---

## Backend Commands (Rust/Tauri)

| Command | What it does |
|---|---|
| `scan_library()` | Walk library root, validate each skill, return list including validation status |
| `read_skill(path)` | Return SKILL.md text + asset list + .skill-meta.json |
| `write_skill(path, content)` | Write SKILL.md text |
| `add_asset(skill_path, src_path)` | Copy an asset file into the skill's assets/ folder |
| `validate_skill(skill_path)` | Check frontmatter, return validation status |
| `detect_ides()` | Iterate IdeAdapter list, return detected with resolved paths |
| `get_install_status(skill, ides)` | Return Current / Outdated / Disabled / Missing per pair |
| `install_skill(skill, ide, rename_to?)` | Copy skill folder; return ConflictInfo if collision |
| `enable_skill(skill, ide)` / `disable_skill(skill, ide)` | Rename folder for soft toggle |
| `sync_all(scenario_name)` | Install/update Missing or Outdated cells in scenario; pause on conflict |
| `list_marketplace_sources()` | Return configured sources with enabled state |
| `fetch_marketplace(source_id)` | Dispatch to the source's `list_skills()` impl |
| `fetch_skill_preview(source_id, skill_path)` | Dispatch to source's `fetch_preview()` |
| `download_skill(source_id, skill_path)` | Dispatch to source's `download()` + write .skill-meta.json |
| `import_from_url(url)` | Clone GitHub URL, write .skill-meta.json |
| `list_projects()` / `add_project(path)` / `remove_project(path)` | Project workspace CRUD |
| `pull_to_project(skill, project)` / `push_to_library(skill, project)` | Project sync ops |
| `list_scenarios()` / `create_scenario(name)` / `rename_scenario(...)` / `delete_scenario(name)` | Scenario CRUD |
| `add_to_scenario(skill, scenario)` / `remove_from_scenario(skill, scenario)` | Scenario membership |
| `set_active_scenario(name)` | Update settings.default_scenario |
| `export_library_zip(dest_path)` | Zip library to dest |
| `check_skills_manager()` / `import_skills_manager(path)` | Migration |
| `read_config()` / `write_config()` | Single config.json read/write |

Total estimated Rust: ~600 lines (up from ~400 with new features). Pure functions where possible; thin Tauri wrappers on top.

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
- Symlink support (V2 — copy only in V1)
- Two-way diff/merge for project workspaces (V2)
- Update detection for Git-based skills (V2 — metadata foundation is in V1)
- Authentication for private marketplace repos (V2)

---

## Acceptance Criteria

1. App launches and detects at least Claude Code and Cursor on a standard install
2. All skills in the library folder appear in the Library screen within 1 second
3. SKILL.md renders correctly as markdown in Skill Detail
4. Inline editor saves changes to disk
5. Install Matrix accurately reflects Current / Outdated / Disabled / Missing state
6. "Sync All" installs or updates every skill in the active scenario, pausing on conflicts
7. Marketplace browses both skills.sh and a configured GitHub repo and renders skill previews
8. "Add to Library" downloads a marketplace skill correctly and writes `.skill-meta.json`
9. Settings: library path change reloads Library screen
10. Settings: manually added IDE appears in the Install Matrix
11. App ships as a single installer (`.msi` Windows, `.dmg` macOS, `.AppImage` Linux)
12. Light mode and dark mode both work
13. URL import: pasting a valid GitHub URL into the Library search bar downloads and adds the skill
14. Conflict modal appears and all three resolution options work correctly
15. Export ZIP: produces a valid archive of the library folder in Downloads
16. Skills-Manager migration: detects an existing install and imports skills correctly
17. Scenarios: create, switch, rename, delete a scenario; switching changes Library and Matrix views
18. Enable/Disable: toggle for any (skill, IDE) pair; cell shows ⏸; re-enable restores
19. Project Workspaces: add a project, push a library skill into it, pull a project skill into the library
20. Skill validator: a skill missing frontmatter shows a ⚠ badge with explanation
21. `.skill-meta.json` is written on every import and read by the detail screen to show source info
22. `tracing` logs are written to `app_data_dir/logs/hub.log` and rotated

---

*End of spec.*
