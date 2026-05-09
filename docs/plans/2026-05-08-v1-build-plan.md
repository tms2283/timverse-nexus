# AI IDE Hub — V1 Build Plan

**Spec:** `docs/specs/2026-05-08-ai-ide-hub-spec.md`
**V2 notes:** `docs/v2-notes.md`
**Date:** 2026-05-08
**Estimated total:** 6–8 weeks solo, building incrementally with a working app at every phase end.

---

## Guiding principles

- Every phase ends with a **runnable app**. Never more than one phase of broken state.
- Build backend command first (as a pure function), wire frontend second (thin Tauri command wraps the pure fn).
- Every Tauri command returns `Result<T, HubError>`. No stringly-typed errors.
- Use `tracing` from day 1 — every command logs entry, params, exit.
- Resist adding anything not in the spec. If an idea comes up mid-build, write it in `docs/v2-notes.md` and keep moving.

---

## Phase 0 — Scaffold + Foundations (1 day)

**Goal:** `cargo tauri dev` launches a window with sidebar, dark mode, and the foundation traits/types in place.

### Scaffold
1. `cargo create-tauri-app ai-ide-hub` — choose React + TypeScript template
2. Frontend deps: `react-router-dom`, `zustand`, `tailwindcss`, `@tailwindcss/typography`, `react-markdown`, `@monaco-editor/react`, `lucide-react`
3. Create 6 placeholder route components: `Library`, `SkillDetail`, `Matrix`, `Marketplace`, `Projects`, `Settings`
4. Sidebar nav with icons linking to each route
5. Light/dark mode toggle (Tailwind `dark:` classes, store preference in localStorage)

### Foundations (in `src-tauri/src/lib.rs` and friends)
6. Define `HubError` enum with all V1 variants (NotFound, InvalidPath, PermissionDenied, ConflictDetected, NetworkError, InvalidManifest, Io, Git, Other). Implement `From<std::io::Error>`. Implement `serde::Serialize`.
7. Add `tracing` + `tracing-subscriber` deps. Initialize logging at app start writing to `app_data_dir/logs/hub.log` with daily rotation.
8. Define `IdeAdapter` struct + `SkillFormat` enum. Create `src-tauri/src/ides.rs` with the 8 hardcoded adapter structs (only data, no logic yet).
9. Define `MarketplaceSource` trait in `src-tauri/src/marketplace/mod.rs`. Create empty stubs for `github.rs` and `skillssh.rs` files.
10. Verify: app launches, sidebar works, dark mode toggles, log file is created on launch.

**Deliverable:** Empty but navigable shell with the foundation types compiled and logging working.

---

## Phase 1 — Config + IDE Detection (1–2 days)

**Goal:** App reads/writes `config.json` and shows detected IDEs in Settings.

### Backend
1. Define nested `Config` struct: `settings`, `scenarios`, `marketplace_sources`, `migration_skipped`. Each section is its own struct.
2. Implement `read_config()` — read from `{app_config_dir}/config.json`, create with defaults if missing (default scenario "All Skills" → null, default marketplace_sources includes skills.sh and the Anthropic public repo).
3. Implement `write_config(config: Config)` — serialize and write atomically (write to temp file, rename).
4. Implement `detect_ides()` — iterate the `IdeAdapter` list from Phase 0, check each `candidate_paths`, return Vec of detected with resolved install path = `parent / skills_subdir`.

### Frontend
5. On mount of Settings: call `read_config` and `detect_ides`
6. Show detected IDEs list with their resolved paths
7. "Re-scan IDEs" button calls `detect_ides` again
8. Library path: folder picker via Tauri dialog plugin
9. Theme selector (light / dark / system)
10. Add IDE manually: name + path inputs → writes to `config.settings.ide_overrides`
11. Marketplace sources list — add/remove/enable/disable

**Verify:** Settings shows real IDEs, library path persists across launches, log file shows command entries.

---

## Phase 2 — Library + Validator (2 days)

**Goal:** Library screen lists all skills with validation badges.

### Backend
1. Define `SkillMeta` struct: `name`, `path`, `modified_at`, `has_assets`, `tags`, `validation_status`, `source_type` (read from `.skill-meta.json` if present).
2. Implement `validate_skill(skill_path)` — parse SKILL.md frontmatter; check name + description; return `(status, messages)`.
3. Implement `scan_library(library_path)` — walk directory, validate each, return Vec<SkillMeta>.
4. Implement `read_skill(skill_path)` → returns `{ markdown, assets, meta }` where meta is `.skill-meta.json` contents.
5. Implement `write_skill(skill_path, content)` — overwrite SKILL.md.
6. Implement `add_asset(skill_path, src_path)` — copy file into `assets/`.

### Frontend (Library)
7. Top bar: scenario picker (placeholder until Phase 3), search/URL input, "New Skill" button
8. Card grid: each card shows name, tag pills, asset count, modified date, source badge, validation dot
9. Search input filters by name client-side; if value starts with `https://`, switch to URL import mode (wired in Phase 5)
10. "New Skill" → name prompt → write blank SKILL.md template

### Frontend (SkillDetail)
11. Read skill_path from route, call `read_skill`
12. Render markdown; show source banner from `.skill-meta.json` if present
13. Asset list with sizes; "Add Asset" via file picker
14. "Edit" button swaps to Monaco; "Save" writes back

**Verify:** Real skills appear, validation badges show correctly on a deliberately broken skill.

---

## Phase 3 — Scenarios (1 day)

**Goal:** Scenarios fully working — switch between named skill sets across Library and Matrix.

### Backend
1. `list_scenarios()` — return `Vec<Scenario { name, skills: Option<Vec<String>> }>`
2. `create_scenario(name)` / `rename_scenario(old, new)` / `delete_scenario(name)` — config writes
3. `add_to_scenario(skill, scenario)` / `remove_from_scenario(skill, scenario)` — config writes
4. `set_active_scenario(name)` — write `settings.default_scenario`

### Frontend
5. Scenario picker component (used in Library + Matrix top bars): dropdown showing all scenarios, current one highlighted, "New Scenario..." option
6. Scenario manager modal (gear icon): rename, delete, view membership
7. Per-skill "Add to scenarios..." button in Skill Detail → multiselect modal
8. Library and Matrix screens filter by active scenario (Library hides cards not in scenario; Matrix only shows rows in scenario)
9. Zustand store holds active scenario; switching triggers refresh of dependent views

**Verify:** Create "Work" scenario, add 3 skills, switch to it, Library shows only those 3.

---

## Phase 4 — Install Matrix + Conflict Handling + Enable/Disable (2 days)

**Goal:** Matrix screen handles install, update, enable/disable, and conflicts cleanly.

### Backend
1. Define `InstallStatus` enum: `Current`, `Outdated`, `Disabled`, `Missing`
2. Define `ConflictInfo` struct
3. `get_install_status(library_path, ide_targets, scenario_skills)` — for each (skill, ide) pair: check if `{install_path}/{name}.disabled/` exists → Disabled; else compare modified times → Current/Outdated/Missing
4. `install_skill(skill_path, ide_install_path, rename_to: Option<String>)` — collision detection → returns ConflictInfo if needed; else recursive copy
5. `enable_skill(skill, ide)` / `disable_skill(skill, ide)` — rename folder between `name/` and `name.disabled/`
6. `sync_all(scenario_name)` — iterate skills in scenario × detected IDEs; call install_skill on Missing/Outdated; stop and return at first conflict

### Frontend
7. Matrix table: rows = scenario skills, cols = detected IDEs
8. Cells: ✓ Current (green), ⚠ Outdated (yellow), ⏸ Disabled (gray), ✗ Missing (red)
9. Click cell → install or update
10. Right-click / context menu: Disable / Enable / Uninstall
11. Conflict modal: Replace / Keep / Rename (text input on Rename)
12. "Sync All" button → loops, pausing at conflicts for input; toast on completion

**Verify:** Install one skill, edit library copy → ⚠. Disable → ⏸. Sync All sees only the active scenario.

---

## Phase 5 — Marketplace + URL Import (2 days)

**Goal:** Browse skills.sh and GitHub repos; add to library with `.skill-meta.json`.

### Backend
1. Implement `GitHubRepoSource` (`marketplace/github.rs`) implementing `MarketplaceSource`:
   - `list_skills` → `https://api.github.com/repos/{repo}/git/trees/{branch}?recursive=1`, filter for `*/SKILL.md`
   - `fetch_preview` → raw.githubusercontent.com fetch
   - `download` → fetch SKILL.md + assets/, write to library, write `.skill-meta.json` with source info
2. Implement `SkillsShSource` (`marketplace/skillssh.rs`):
   - skills.sh has a public API — research and adapt; mostly the same pattern
   - If skills.sh API turns out to be unstable or undocumented, defer this source to V1.5 and ship V1 with GitHub-only
3. `list_marketplace_sources()` — return enabled sources from config
4. `fetch_marketplace(source_id)`, `fetch_skill_preview(source_id, skill_path)`, `download_skill(source_id, skill_path)` — dispatch to the right impl
5. `import_from_url(url)` — parse URL, shallow clone via `git2`, copy folder + write `.skill-meta.json`

### Frontend
6. Marketplace screen: source picker (left), skill list (middle), preview pane (right)
7. "Add to Library" → download + toast + optional "Install to IDEs?" prompt
8. Library URL import: when search input starts with `https://`, on Enter call `import_from_url`, navigate to new skill on success

**Verify:** Browse Anthropic public repo, add a skill, verify `.skill-meta.json` is correct. Paste a URL into Library search, skill appears.

---

## Phase 6 — Project Workspaces (1 day)

**Goal:** Manage `<project>/.claude/skills/` per registered project.

### Backend
1. `list_projects()` — return `settings.projects` array
2. `add_project(path)` / `remove_project(path)` — config writes
3. `scan_project_skills(project_path)` — look for `.claude/skills/` (or other IDE-specific subdirs based on detected IDE), return skill list
4. `pull_to_project(skill, project)` — copy library skill into project's local skills folder
5. `push_to_library(skill, project)` — copy project skill into library, write `.skill-meta.json` with source_type "local"

### Frontend
6. Projects screen: list of registered projects with skill counts
7. Project detail: list of project-local skills, push/pull buttons per skill
8. "Add Project" button → folder picker → register

**Verify:** Add a project that has `.claude/skills/`, see its skills, push one to library.

---

## Phase 7 — Migration + Export + Polish + Packaging (3–4 days)

**Goal:** Shippable installer with no rough edges.

### Skills-Manager Migration
1. `check_skills_manager()` — check known SM paths
2. `import_skills_manager(sm_path, library_path)` — walk for SKILL.md, copy + write `.skill-meta.json`
3. First-launch banner: "Found Skills-Manager. Import?" → calls migration, sets `migration_skipped: true`
4. Folder picker fallback if SM structure unreadable

### Export ZIP
5. `export_library_zip(dest_path)` — walk library, write to ZIP
6. Settings button → save dialog → call command → success toast

### Polish
7. Error toasts for every failure path (network, permission, parse, conflict resolution)
8. Loading states (skeletons on Library, Matrix, Marketplace, Projects)
9. Empty states (library empty, no IDEs detected, source fails to load, no projects)
10. Zustand store: lift config, detected IDEs, library skills to global state
11. App icon
12. Window min size in `tauri.conf.json` (~1000×700 to fit the 6 screens comfortably)
13. Settings: "Open log file" link uses `tauri-plugin-opener`

### Packaging
14. Build installers: `.msi`, `.dmg`, `.AppImage`
15. Run all 22 acceptance criteria; fix anything that fails

---

## Dependency reference

```toml
# Cargo.toml
[dependencies]
serde = { version = "1", features = ["derive"] }
serde_json = "1"
tokio = { version = "1", features = ["full"] }
reqwest = { version = "0.12", features = ["json"] }
walkdir = "2"
dirs = "5"
zip = "0.6"
git2 = "0.18"
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter"] }
tracing-appender = "0.2"
gray_matter = "0.2"     # YAML frontmatter parsing
chrono = { version = "0.4", features = ["serde"] }
thiserror = "1"          # nicer HubError derives
```

```json
// package.json
"react-router-dom": "^6",
"zustand": "^5",
"react-markdown": "^9",
"@monaco-editor/react": "^4",
"@tailwindcss/typography": "^0.5",
"lucide-react": "^0.400.0"
```

---

## Stuck? Debug with these patterns

- Test Rust commands in isolation by calling `invoke('command_name', { ... })` from DevTools.
- Check `hub.log` for command entries — every Tauri command should log entry + exit at minimum.
- If a command works in DevTools but not from the UI, the bug is in frontend wiring, not Rust.

---

## Out of scope (do not build these in V1)

- No SQLite — see V2 notes if scenarios get richer
- No CLI
- No symlinks — copy only (V2)
- No MCP management — separate app or never
- No auto-update of the hub itself in V1 (see V2 notes)
- No update detection for skills (V1 writes the metadata; V2 reads it)
- No diff view (V2 — same metadata foundation)

---

*End of build plan.*
