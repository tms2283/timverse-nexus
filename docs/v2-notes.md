# V2 Notes — Foundation Hooks Already in V1

> Purpose: capture features deliberately deferred from V1, with notes on whether V1 architecture already supports them or what we'd need to add. Read this before V2 planning starts.

**Date:** 2026-05-08
**Status:** Living document — update when V1 is shipped and reality has informed the list.

---

## Items with V1 architectural prep already done

These need only additive code in V2 — no V1 refactors required.

### Symlink install mode
**V1 prep:** `install_skill` will accept an `InstallMethod` enum (V1 only implements `Copy`).
**V2 work:** add `Symlink` variant; on Windows fall back to `Copy` with a Doctor warning if symlink permissions aren't available.
**Why:** xingkongliang's app uses symlinks as default — instant updates, no per-IDE staleness, no disk duplication. The cost is that Windows often refuses symlinks without admin/Developer Mode.
**Effort:** ~50 lines Rust + a Settings toggle.

### Update detection for Git-based skills
**V1 prep:** every imported skill has `.skill-meta.json` storing `source_url` + `source_commit`.
**V2 work:** background task pings each Git source's API for the latest commit hash; if different from stored, mark the skill ⬆ Update Available in the Library and Detail views.
**Why:** users importing community skills want to know when upstream improves them.
**Effort:** ~150 lines Rust + UI badge + "Pull update" button.

### Diff view (compare local vs upstream)
**V1 prep:** `.skill-meta.json` has the source URL needed to fetch upstream.
**V2 work:** "Diff" button in Skill Detail → fetch upstream content → render side-by-side diff (use `monaco-editor`'s diff mode — it's already a frontend dep).
**Effort:** ~100 lines mostly frontend.

### Two-way sync for project workspaces
**V1 prep:** project workspaces exist; pull and push are V1 actions.
**V2 work:** detect divergence between project copy and library copy; show diff; offer merge/replace/keep options.
**Effort:** ~150 lines Rust + a diff modal.

### Skill versioning / rollback
**V1 prep:** none required, but if added in V1: optional `.versions/` subfolder gets created on every overwrite.
**V2 work:** UI to browse versions and roll back.
**Effort:** ~100 lines if `.versions/` is already being written; ~250 lines if not.
**Decision needed:** start writing `.versions/` in V1 (cheap insurance) vs. wait for V2.

### Plugin loading for new IDE adapters and marketplace sources
**V1 prep:** the trait architecture (`IdeAdapter` struct list, `MarketplaceSource` trait) IS the foundation.
**V2 work:** add a loader that reads adapters from a `~/.config/ai-ide-hub/plugins/` folder (TOML configs for IDE adapters; small Rust binaries or WASM for marketplace sources).
**Why:** lets the community add IDE support without forking. Big multiplier on the app's usefulness.
**Effort:** ~200 lines Rust + a plugin install UI.

### Format translation between IDEs
**V1 prep:** `IdeAdapter.format` field is `SkillFormat` enum with a `Custom(fn)` variant; V1 only uses `SkillMd`.
**V2 work:** implement `Custom` translators for IDEs that don't natively read SKILL.md (Cursor's `.cursorrules`, GitHub Copilot's `.github/copilot-instructions.md`, etc.).
**Why:** today Cursor users can't use Claude-format skills directly. V2 makes the app actually multi-IDE in spirit, not just in install path.
**Effort:** per-format translators ~50 lines each, plus a capability-loss warning system (~100 lines).

---

## Items that need no V1 prep — just additive V2 work

### System tray notifications
**V2 work:** Tauri 2 has tray-icon support. Drop-in. Notify on: sync complete, update available, conflict needs resolution.
**Effort:** ~50 lines.

### Full-text search across SKILL.md content
**V2 work:** index SKILL.md content into an in-memory map at scan time; search hits both name and content.
**Effort:** ~30 lines if we're not picky about ranking.

### Webhook-based marketplace updates
**V2 work:** extend `MarketplaceSource` trait with optional `subscribe()` method; sources that support webhook delivery (skills.sh maybe) push update notifications.
**Effort:** ~100 lines.

### Skill comments / personal notes
**V2 work:** allow `.notes.md` next to SKILL.md; render in Skill Detail; edit in Monaco. Already preserved by V1 since V1 copies the whole folder.
**Effort:** ~50 lines.

### Import from clipboard
**V2 work:** "New Skill from Clipboard" button → paste SKILL.md text → parse frontmatter → create folder.
**Effort:** ~30 lines.

### Skill dependency resolution
**V2 work:** parse `dependencies:` from frontmatter (V1 ignores it); when installing a skill with dependencies, prompt to install them too.
**Effort:** ~80 lines.

### Multi-machine library sync via Git
**V1 prep:** library is plain files — already Git-friendly without any V1 changes.
**V2 work:** Settings option: "Connect library to Git remote." Run `git init`, set remote, periodic auto-commit + push/pull.
**Effort:** ~150 lines.

### Update notification on app start
**V2 work:** check the hub's own GitHub releases for new versions; show in-app banner.
**Effort:** ~50 lines (or use Tauri's built-in updater plugin).

---

## Items deliberately not planned for

These came up in the original 1700-line spec or in adjacent skills-manager apps but were judged to be the wrong direction even for V2.

- **MCP server management** — separate problem domain; would dilute focus. If we want it later, build it as a sibling app.
- **OAuth integrations (Composio etc.)** — too much surface area, secrets management, auth flow complexity.
- **Token optimizer** — out of scope; this is an LLM-runtime concern, not a skills-management one.
- **Eval harnesses / auto-improvement loops** — separate product. Would require an LLM runtime.
- **CLI** — user explicitly excluded.
- **Cloud sync as a hosted service** — Git remote sync (above) covers the same need without infrastructure.
- **Team workspaces / billing** — out of personal-first scope.

---

## V1.5 candidates (small, near-term, post-V1)

If V1 ships and feedback says "wish it had X," these are the most likely first additions because they're small and don't need new architecture:

1. Symlink install mode (high user demand on macOS/Linux)
2. Update detection (needs the metadata file V1 already writes)
3. System tray notifications
4. Full-text search
5. Skill versioning (only useful if started early — decide before V1 freeze)

---

## Architectural review notes

Before starting V2 work, re-examine these V1 decisions and decide if they still hold:

- **Filesystem-only storage:** if V2 needs scenarios with metadata richer than name → skill list, evaluate switching to a single `state.json` (not SQLite). DB only enters the picture if we hit a real perf issue, which is unlikely below ~10,000 skills.
- **Single config.json:** if it grows past ~500 lines, split into `settings.json`, `scenarios.json`, `sources.json`. The V1 code is already structured to make this trivial.
- **No background tasks in V1:** V2's update detection introduces the first background task. Decide on the task scheduling model (Tokio interval? Tauri command on a timer?) before adding more.
- **Tracing logs on by default:** review log volume after a month of real use. Add log level toggle in Settings if needed.

---

*End of V2 notes.*
