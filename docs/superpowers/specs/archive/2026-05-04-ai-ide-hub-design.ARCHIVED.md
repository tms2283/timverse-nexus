---
title: AI IDE Hub — Design Specification
version: 1.1 (V1 revised)
status: Draft — pending scope sign-off
date: 2026-05-04
author: tmsch <schmoyertm@gmail.com>
scope: V1 (Phase 1, revised) + V1.1 milestone
license: MIT (planned)
changelog: |
  v1.1 — Multi-evaluator scope revision (Perplexity + Gemini + author decisions).
  Deferred: auto-improvement loop, compressive optimizer, dylib extensions,
  6 IDE adapters. Added: symlink-first install, conflict resolution, auto-update
  with rollback, MCP robustness design, lightweight event logging,
  Skills-Manager migration, per-module update scheduling.
---

# AI IDE Hub — Design Specification (v1.1)

---

## 1. Executive Summary

The AI IDE Hub is a cross-IDE **control plane** for AI development assets — skills, MCP servers, agents, prompt packs, IDE rules, webhooks, scripts, `AGENTS.md` packages, and policy packs — managed centrally across AI coding tools. V1 ships with four IDE adapters: **Claude Code, Codex, Antigravity, and VS Code with Copilot**. V1.1 adds Cursor, Windsurf, Cline, RooCode, Claude Desktop, and MS Copilot.

The hub is built as a **Tauri 2 + React 19 + Rust** desktop app. It ships as cross-platform installers (`.msi`, `.dmg`, `.deb`/`.AppImage`/`.rpm`). Frontend uses Tailwind CSS v4, Radix UI primitives, and Monaco Editor. Backend is split into focused Rust crates: `registry`, `adapters`, `runtime`, `governance`, `shared`. Local state lives in SQLite via `sqlx`; secrets live in the OS keychain via the `keyring` crate; never on disk.

V1 ships: 50 priority seed assets (full 250+ in V1.1), all 4 V1 IDE adapters, **MCP configuration management** (read/write per-IDE MCP configs, inject credentials from keychain, verify server binaries are findable), **Install from URL/GitHub** flow that lets users add any manifest-compliant asset by pasting a repo URL, **"Installed Where" matrix view** showing asset×IDE coverage at a glance, **Export/Backup as ZIP** for manual safety nets, Composio OAuth integration that writes tokens into the right IDE configs, Skill Creator v2 with cross-IDE compatibility layer, manual skill editing with Copy Skill + Import from Clipboard workflow, in-app documentation, Doctor diagnostics with 30+ checks (covering MCP config validity, binary resolution, credential injection — with per-IDE health badges surfaced on Catalog filter chips), plugin SDK (WASM only, internal-first — no public sample repos in V1), token optimizer **lossless strategy only** (structural deferred to V1.1; compressive deferred to V2), eval harness **schema only** (running deferred to V2; V1 catalog uses static seed scores from manifests), automatic app and module updates with rollback, and a CLI sibling (`hub` binary). **Deferred to V1.1:** structural token optimizer, filesystem watcher for Skill Creator, public plugin SDK sample repos, webhook-template asset kind. **Deferred to V2:** the MCP process supervisor, unified `localhost:7474` endpoint, multiplexer, stdio transport, deadlock prevention, process health checks, MCP-response token optimization, eval harness execution, the auto-improvement loop, the compressive optimizer, and Local LLM Acceleration. See §21 for full V1.1 / V2 design.

This is a **personal-first** project intended for eventual open-source release under MIT. V1 is single-user / single-machine. V2+ adds workspaces, sync, team governance, and the auto-improvement loop.

---

## 2. Problem and Motivation

AI development has fragmented across ten-plus tools that each need their own skill folders, rule files, MCP configs, prompt packs, and agent definitions. A developer who uses Claude Code in the terminal, Cursor for inline edits, Codex for background DevOps, and Antigravity for agentic work spends a meaningful share of their week:

- Hunting for the right skill across `awesome-copilot`, Anthropic's official repo, Composio's listings, Firecrawl's curated set, agensi.io, and dozens of personal GitHub repos.
- Copy-pasting `SKILL.md`, `.cursorrules`, AGENTS.md, and tool-specific manifest files into the right per-tool path on the right OS.
- Re-configuring the same MCP servers (Firecrawl, Playwright, GitHub, E2B, Figma, Composio) inside every tool's settings.
- Diagnosing why a skill works in Claude Code but not Codex, or why VS Code Copilot doesn't see the rule file they just wrote.
- Re-pasting API keys into N different configs whenever a token expires.

Existing skill-management apps (notably Skills-Manager.exe) cover only the symlink-sync layer for a few tools. They do not search, sort by popularity, manage MCP runtime, handle OAuth, run install-path verification, or expose extension points.

The hub fills this gap.

---

## 3. Audience and Scope

### 3.1 Primary Audience

Solo developers who run two or more AI coding tools and want one place to discover, install, configure, run, diagnose, and improve their AI assets. Build for the user; design for an eventual public OSS release.

### 3.2 In Scope for V1

- **Catalog**: browse, search, sort, filter 50 priority seed assets (full 250+ in V1.1) plus user-imported and user-authored ones.
- **Install/uninstall**: one-click multi-target installation. Symlink-first; copy fallback. Each install verified by automated install-path test.
- **Install from URL / GitHub** (§6.8): paste a Git repo URL or HTTPS manifest URL; hub clones, validates the manifest, registers the asset, optionally installs to selected targets. Same pipeline as seed asset import. Supports raw `git@`, `https://github.com/...`, `https://gist.github.com/...`, and direct `https://.../asset.yaml` URLs.
- **"Installed Where" matrix view** (§12.1): a Control Plane sub-screen showing assets-on-rows × IDEs-on-columns, each cell green/red/yellow for installed / broken / not-installed. The visual proof of cross-IDE coverage.
- **Export / Backup as ZIP** (§14.5): one button in Settings exports all installed assets, IDE config snapshots, the SQLite database, and the keychain reference index (without secret values) as a timestamped ZIP. Doubles as a manual rollback safety net before V2 cloud sync.
- **Adapters for 4 IDE targets**: Claude Code, Codex, Antigravity, VS Code with Copilot.
- **MCP configuration management** (V1 scope, see §6.6): read each IDE's MCP config format and write server entries to it; inject keychain-stored credentials at config-write time; verify that declared MCP server binaries are actually installed and resolvable; surface config-validity issues in Doctor (correct JSON/TOML structure, no missing required fields, binary path resolves). The hub does **not** spawn or supervise MCP servers in V1 — each IDE continues to run its own.
- **Composio integration**: OAuth across 250+ enterprise platforms; tokens go to keychain and are stamped into each enabled IDE's MCP config at write time.
- **Skill Creator v2**: Claude-native skill execution + cross-IDE compatibility layer (Companion mode + Custom mode in Workbench). **No filesystem watcher in V1** — users use Copy Skill + Import from Clipboard for round-trip authoring.
- **Manual skill editing**: Monaco editor in Workbench with frontmatter validator.
- **Copy Skill + Import from Clipboard workflow**: one-click clipboard copy in any target's format; paste back through Import to update the registered version after AI improvement in the IDE.
- **Doctor diagnostics**: 30+ built-in checks across IDE, MCP-config, Secrets, Filesystem, Network categories. Per-IDE health badges surface on Catalog filter chips so issues are visible during everyday browsing, not only on the Doctor tab. Auto-fix where safe.
- **Token optimizer — lossless strategy only**: dedupe, whitespace normalization, comment stripping. Structural deferred to V1.1 alongside V2 supervisor (its primary payoff is intercepting MCP responses, which V1 can't do). Compressive deferred to V2 (depends on Local LLM Acceleration).
- **In-app documentation**: MDX bundled in binary, command-palette searchable, deep-linked from Doctor.
- **Plugin SDK** — internal-first: five extension points, WASM format only (dylib deferred to V2), signed manifests. **Public sample-extension repos and `crates.io` publication are V1.1**, after the hub team has authored at least three production extensions through the SDK.
- **CLI sibling** (`hub` binary): `install`, `uninstall`, `list`, `doctor`, `mcp`, `extensions`, `import`, `export` subcommands with `--json` output.
- **Audit log + telemetry**: local, opt-in upload only in V2+.
- **Auto-update system**: Tauri updater for the app binary; per-module update scheduling for assets, skills, MCP configs, and documentation. Rollback on failed update. Manual ZIP export complements auto-update as a user-controlled safety net (§14.5).
- **Conflict resolution**: explicit collision handling for MCP server names, skill IDs, and install paths.
- **Skills-Manager migration wizard**: detect existing Skills-Manager installation and import state.
- **Eval harness — schema only**: `eval_runs` table exists for V2 readiness; V1 catalog sort-by-eval-score and token-optimizer impact display use static `evals.composite_score` baked into seed asset manifests. No harness execution in V1.
- **`HubError` enum with `#[non_exhaustive]`** from day one (see §4.4): all anticipated error variants — including ones whose corresponding subsystems (MCP supervisor, eval runner, compressive optimizer, sync) don't ship in V1 — are declared upfront so V1.1 / V2 additions are non-breaking for SDK consumers.

### 3.3 In Scope for V1.1 (follow-on milestone, ~6–8 weeks post-V1)

- Remaining 6 IDE adapters: Cursor, Windsurf, Cline, RooCode, Claude Desktop, MS Copilot.
- Full 250+ seed assets with complete install-path test coverage.
- **Structural token optimizer**: section pruning, Progressive Disclosure, pagination — primarily targeting skill-load and prompt-pack chokepoints in V1.1; the MCP-response chokepoint becomes available when V2 supervisor lands.
- **Filesystem watcher for Skill Creator**: cross-platform debounced watch on Claude Code skills directory; auto-detect and auto-import new/modified skills authored via Skill Creator v2 in Claude Code. Replaces the V1 manual Copy/Import round trip.
- **Public Plugin SDK release**: `ai-ide-hub-sdk` published to `crates.io` at `0.1.0`, five public sample extension repos under `extensions-samples/`, full extension authoring docs.
- **`webhook-template` asset kind**: n8n templates, Codex automations, custom webhook recipes. Adds Workbench editor templates and per-target adaptation logic.
- Expanded Skill Creator cross-IDE compatibility (additional target formats).
- Full install-path test matrix across all adapters × all platforms.

### 3.4 Out of Scope for V1/V1.1

- **MCP process supervision and unified endpoint** (V2 — see §21.2): spawning MCP servers, the `localhost:7474/mcp` multiplexer, stdio transport translation, deadlock prevention, zombie cleanup, health-monitoring loops with auto-restart, MCP-process Doctor checks (server alive, ping responsive), token optimizer interception of MCP responses. V1 manages MCP **configuration**; each IDE runs its own MCP servers as it does today.
- Cloud sync across machines (V2 — see §21.7).
- Team workspaces and private registries (V2 — see §21.8).
- Auto-improvement loop — candidate generation, E2B sandboxing, diff approval (V2 — see §21.5).
- **Local LLM Acceleration** — `LocalLlmProvider`, GGUF runtime, hardware detection, model downloads (V2 — see §21.3).
- Hosted backend, billing, accounts (deferred indefinitely; OSS bias).
- Mobile clients (V3 if at all — see §21.11).
- Native dylib extensions (V2 with explicit user consent model — see §21.6).
- Compressive token optimizer / LLMLingua-2-style compression (V2, depends on Local LLM Acceleration — see §21.4).
- Integrated AI chat interface for testing skills (Skills-Manager's roadmap, not ours — see §21.11).

### 3.5 Non-Goals

- Replacing any IDE. The hub never edits open files in another tool; it manages assets.
- Becoming a model gateway. Routing stays with the IDEs; the hub configures, it does not proxy.
- Becoming a generic workflow automation platform. n8n integration is an asset kind, not a rebuild.

---

## 4. Architecture

### 4.1 Five Layers

```
┌──────────────────────────────────────────────────────────────────┐
│  UX layer        React 19 + Tailwind v4 + Radix UI + Monaco      │
│                  Catalog · Workbench · Control Plane · Settings  │
├──────────────────────────────────────────────────────────────────┤
│  Governance      Policies · Audit log · Secrets (keychain)       │
│  layer           Composio OAuth · Plugin signature verification  │
│                  codex-plugin-scanner · Trust tiers              │
├──────────────────────────────────────────────────────────────────┤
│  Runtime         Eval harnesses (bench only) · Token optimizer   │
│  layer           (skills/prompt-packs/context bundles only)      │
│                  Webhook execution · local HTTP API              │
│                  V2: McpHost supervisor + multiplexer (see §21.2)│
├──────────────────────────────────────────────────────────────────┤
│  Adapter         Per-IDE install logic · path resolution         │
│  layer           Symlink manager · format translation            │
│                  MCP config read/write · binary verification     │
│                  Credential injection · conflict resolution      │
├──────────────────────────────────────────────────────────────────┤
│  Registry        SQLite catalog · manifest schema · versioning   │
│  layer           Marketplace sources · content-addressed blobs   │
│                  Conflict registry · MCP event log              │
└──────────────────────────────────────────────────────────────────┘
```

### 4.2 Project Layout

```
ai-ide-hub/
├── Cargo.toml                              workspace manifest
├── package.json                            React app
├── tauri.conf.json                         Tauri config
├── src/                                    React 19 frontend
│   ├── routes/
│   │   ├── catalog/
│   │   ├── workbench/
│   │   ├── control-plane/
│   │   ├── settings/
│   │   └── onboarding/
│   ├── components/
│   ├── hooks/
│   │   ├── useFeature.ts                   feature flag hook
│   │   └── useUpdateStatus.ts              module update status hook
│   └── lib/
│       └── invoke.ts                       tauri.invoke wrappers
├── src-tauri/
│   ├── Cargo.toml
│   ├── src/main.rs                         Tauri entrypoint
│   └── crates/
│       ├── shared/                         types, errors, manifest schema
│       ├── registry/                       SQLite, sqlx, migrations, blob store
│       ├── adapters/                       IdeAdapter trait + 4 V1 impls
│       ├── runtime/                        MCP, evals, optimizer, event log
│       ├── governance/                     secrets, audit, policies
│       ├── updater/                        app updater + module update scheduler
│       └── sdk/                            ai-ide-hub-sdk (public crate, WASM only)
├── tests/
│   ├── install-paths/                      JSON test cases (tiered: smoke + full)
│   └── integration/
├── docs/                                   MDX, bundled into binary
├── extensions-samples/                     5 sample extensions (WASM)
└── cli/                                    `hub` binary (separate target)
```

### 4.3 IPC Model

The React frontend never touches the filesystem, network, or processes directly. All side-effecting work flows through Tauri commands:

```rust
#[tauri::command]
async fn install_skill(asset_id: String, targets: Vec<String>) -> Result<InstallReport, HubError>
```

Frontend calls `invoke('install_skill', { assetId, targets })`. Streaming progress uses Tauri events. This boundary is the security gate: every command validates inputs, checks permissions, and logs to the audit trail.

### 4.4 HubError Convention

All fallible operations in the hub return `Result<T, HubError>`. The `HubError` enum lives in `src-tauri/crates/shared/src/error.rs` and is the single error type exposed across the Tauri command boundary.

**Design rules:**

1. `HubError` is declared `#[non_exhaustive]` from day one so V1.1 / V2 can add variants without a breaking change for SDK consumers.
2. All currently-anticipated error domains — including ones whose corresponding subsystems (MCP process supervisor, eval runner, compressive optimizer, cloud sync) don't ship in V1 — are declared as stubs in V1 so their addition in V2 is non-breaking.
3. Every variant carries enough structured data for the frontend to render a user-actionable message without string-parsing the error.

**Skeleton (V1):**

```rust
#[non_exhaustive]
#[derive(Debug, thiserror::Error, serde::Serialize)]
pub enum HubError {
    // Registry / catalog
    #[error("asset not found: {id}")]
    AssetNotFound { id: String },
    #[error("manifest validation failed: {detail}")]
    ManifestInvalid { detail: String },
    #[error("content hash mismatch for asset {id}")]
    ContentHashMismatch { id: String },

    // Install
    #[error("install failed for {asset_id} on {target}: {reason}")]
    InstallFailed { asset_id: String, target: String, reason: String },
    #[error("conflict on install: {conflict_type} — {detail}")]
    InstallConflict { conflict_type: String, detail: String },
    #[error("symlink creation failed: {path}")]
    SymlinkFailed { path: String },

    // IDE adapter
    #[error("IDE {ide} not detected")]
    IdeNotDetected { ide: String },
    #[error("IDE {ide} version {version} is not supported")]
    IdeVersionUnsupported { ide: String, version: String },

    // MCP config (V1)
    #[error("MCP config write failed for {ide}: {detail}")]
    McpConfigWriteFailed { ide: String, detail: String },
    #[error("MCP binary not found: {binary}")]
    McpBinaryNotFound { binary: String },

    // MCP supervisor (V2 stub — see §21.2)
    // V2: replace stub with real supervisor errors
    // See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.2
    #[error("MCP supervisor error (V2)")]
    McpSupervisorError,

    // Secrets / keychain
    #[error("keychain access denied for secret {name}")]
    KeychainDenied { name: String },
    #[error("secret not found: {name}")]
    SecretNotFound { name: String },

    // Token optimizer
    #[error("optimizer strategy {strategy} failed: {detail}")]
    OptimizerFailed { strategy: String, detail: String },

    // Eval harness (V2 stub — see §21.5)
    // V2: replace stub with real harness errors
    // See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.5
    #[error("eval harness error (V2)")]
    EvalHarnessError,

    // Cloud sync (V2 stub — see §21.7)
    // V2: replace stub with real sync errors
    // See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.7
    #[error("cloud sync error (V2)")]
    CloudSyncError,

    // Plugin / extension
    #[error("extension {id} failed to load: {detail}")]
    ExtensionLoadFailed { id: String, detail: String },
    #[error("extension {id} is not signed")]
    ExtensionUnsigned { id: String },

    // URL import
    #[error("URL import failed for {url}: {detail}")]
    UrlImportFailed { url: String, detail: String },

    // I/O and database
    #[error("database error: {0}")]
    Database(#[from] sqlx::Error),
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    // Catch-all for unexpected errors
    #[error("internal error: {0}")]
    Internal(String),
}
```

The `serde::Serialize` derive ensures `HubError` can cross the Tauri IPC boundary as JSON. The frontend maps each variant's tag to a localised error message.

---

## 5. Canonical Asset Model

### 5.1 Asset Kinds

| Kind | Description | V1 examples | Notes |
|---|---|---|---|
| `skill` | Reusable agent capability with `SKILL.md` | code-reviewer, frontend-design, test-driven-development | |
| `mcp-server` | Model Context Protocol server | firecrawl, playwright, github, e2b, composio, figma | |
| `prompt-pack` | Slash-commands, prompt templates | superpowers slash-commands, antigravity-workflows | |
| `ide-rule` | IDE-specific rule file | `.cursorrules` templates from awesome-cursorrules | |
| `agent` | Agent template (LangGraph, CrewAI, AutoGen) | reviewer-crew, research-graph | |
| `webhook-template` | Automation flows | n8n templates, Codex automations | **V1.1** — see §21.10.7 |
| `script` | Helper scripts | post-install hooks, env doctors | |
| `policy-pack` | Security/governance bundles | trail-of-bits-security, codex-plugin-scanner config | |
| `agents-md` | Repo-wide instruction documents | AGENTS.md, CLAUDE.md, copilot-instructions templates | |
| `extension` | Hub plugin (WASM only in V1) | community adapters, custom marketplace sources | |

### 5.2 Manifest Format

Manifests live at the asset root as `asset.yaml`:

```yaml
schema: aih/v1
id: superpowers
kind: skill
version: 5.0.7
name: Superpowers
description: Brainstorm → spec → plan → subagent execution → TDD → review
author: { name: "Jesse Vincent", github: "obra" }
license: MIT
repo: https://github.com/obra/superpowers
targets: [claude-code, codex]
capabilities: [planning, tdd, review, multi-agent]
dependencies: []
requires:
  runtimes: [node>=20]
  secrets: []
trust:
  signed_by: ed25519:abc123...
  scanned_at: 2026-04-30T12:00:00Z
  scanner: codex-plugin-scanner-1.4
popularity:
  stars: 40900
  downloads: 287400
  last_updated: 2026-04-28
evals:
  composite_score: 0.91
  last_run: 2026-04-30
optimizer_max_level: structural
install:
  source: { type: git, url: https://github.com/obra/superpowers, ref: v5.0.7 }
  layout: skill
  install_strategy: symlink                # symlink | copy | auto (default: auto)
  post_install: [scripts/postinstall.sh]
tests:
  install_path: tests/superpowers.install.json
  smoke: scripts/smoke.sh
compatibility:
  native_target: claude-code               # the format this asset is authored for
  adaptable_to: [codex, vscode-copilot]   # targets supported via compatibility layer
```

The `install_strategy` field defaults to `auto`: symlink if the target filesystem supports it and no conflict exists; fall back to copy on any error or user override. See §6.2.

The `compatibility` fields drive the Skill Creator cross-IDE adapter in §7.4.

### 5.3 Storage Schema

> **Note:** The schema uses SQLite (via sqlx). Despite surface similarity to Postgres DDL, SQLite's type affinity, NULL handling, and constraint enforcement differ. Do not assume Postgres compatibility; avoid dialect-specific features (e.g., `RETURNING`, `SERIAL`, window functions pre-3.25). All `TEXT NOT NULL` columns should be validated at the application layer, not assumed enforced by SQLite.

```sql
CREATE TABLE assets (
  id              TEXT PRIMARY KEY,
  kind            TEXT NOT NULL,
  version         TEXT NOT NULL,
  name            TEXT NOT NULL,
  description     TEXT,
  author_json     TEXT,
  license         TEXT,
  repo_url        TEXT,
  manifest_yaml   TEXT NOT NULL,
  content_hash    TEXT NOT NULL,
  added_at        TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  source          TEXT NOT NULL,
  native_target   TEXT,
  workspace_id    TEXT             -- null in V1; ready for V2 multi-tenant
);

CREATE TABLE asset_targets (
  asset_id  TEXT REFERENCES assets(id) ON DELETE CASCADE,
  target    TEXT NOT NULL,
  PRIMARY KEY (asset_id, target)
);

CREATE TABLE asset_capabilities (
  asset_id    TEXT REFERENCES assets(id) ON DELETE CASCADE,
  capability  TEXT NOT NULL,
  PRIMARY KEY (asset_id, capability)
);

CREATE TABLE asset_popularity (
  asset_id      TEXT PRIMARY KEY REFERENCES assets(id) ON DELETE CASCADE,
  stars         INTEGER NOT NULL DEFAULT 0,
  downloads     INTEGER NOT NULL DEFAULT 0,
  last_updated  TEXT
);

CREATE TABLE installations (
  id                INTEGER PRIMARY KEY,
  asset_id          TEXT NOT NULL REFERENCES assets(id),
  target            TEXT NOT NULL,
  version           TEXT NOT NULL,
  status            TEXT NOT NULL,           -- installed | broken | drifted | conflict
  installed_at      TEXT NOT NULL,
  install_path      TEXT NOT NULL,
  install_strategy  TEXT NOT NULL DEFAULT 'symlink',  -- symlink | copy
  workspace_id      TEXT
);

CREATE TABLE install_conflicts (
  id            INTEGER PRIMARY KEY,
  asset_id      TEXT NOT NULL REFERENCES assets(id),
  target        TEXT NOT NULL,
  conflict_type TEXT NOT NULL,               -- path | mcp_name | skill_id
  conflicting_asset_id TEXT REFERENCES assets(id),
  conflict_detail TEXT NOT NULL,
  detected_at   TEXT NOT NULL,
  resolved_at   TEXT,
  resolution    TEXT                         -- kept_existing | replaced | renamed | user_choice
);

CREATE TABLE eval_runs (
  id            INTEGER PRIMARY KEY,
  asset_id      TEXT NOT NULL REFERENCES assets(id),
  harness       TEXT NOT NULL,
  score         REAL,
  started_at    TEXT NOT NULL,
  finished_at   TEXT,
  log_ref       TEXT                          -- path to log file in blob store, NOT a blob
);

-- MCP server config registry (V1 — tracks entries written to IDE configs by §6.6).
-- Does NOT track running processes (that is §21.2 V2 scope).
CREATE TABLE mcp_servers (
  id            TEXT PRIMARY KEY,               -- stable server ID (e.g. "firecrawl")
  name          TEXT NOT NULL,                  -- display name
  binary_path   TEXT NOT NULL,                  -- resolved path to server binary
  transport     TEXT NOT NULL DEFAULT 'stdio',  -- stdio | http (http is V2)
  secret_refs   TEXT,                           -- JSON array of secret names in keychain
  config_json   TEXT NOT NULL,                  -- server args/env template (no resolved secrets)
  added_at      TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE mcp_server_targets (
  server_id  TEXT REFERENCES mcp_servers(id) ON DELETE CASCADE,
  target     TEXT NOT NULL,                     -- IDE target that has this server configured
  config_path TEXT NOT NULL,                    -- path to IDE config file that was written
  written_at  TEXT NOT NULL,
  PRIMARY KEY (server_id, target)
);

-- Lightweight MCP event log — schema declared in V1; populated in V2 by MCP process supervisor.
-- V1: table exists but stays empty (no MCP runtime in V1 — see §11 and §21.2).
-- Full design rationale: see §11.
CREATE TABLE mcp_events (
  id            INTEGER PRIMARY KEY,
  ts            TEXT NOT NULL,
  session_id    TEXT NOT NULL,
  server_id     TEXT NOT NULL,
  tool_name     TEXT NOT NULL,
  status        TEXT NOT NULL,               -- ok | error | timeout | crash
  latency_ms    INTEGER,
  input_tokens  INTEGER,
  output_tokens INTEGER,
  error_code    TEXT,
  expires_at    TEXT NOT NULL                -- 30-day TTL, purged by cleanup job
);
CREATE INDEX idx_mcp_events_server ON mcp_events(server_id, ts);
CREATE INDEX idx_mcp_events_expires ON mcp_events(expires_at);

-- Secrets: use sentinel '__global__' instead of NULL to avoid SQLite NULL uniqueness trap.
CREATE TABLE secrets (
  name          TEXT NOT NULL,
  asset_id      TEXT NOT NULL DEFAULT '__global__',
                                             -- '__global__' = global secret (no asset scope)
  keychain_ref  TEXT NOT NULL,               -- never the secret itself
  created_at    TEXT NOT NULL,
  PRIMARY KEY (name, asset_id)
);

CREATE TABLE audit_log (
  id        INTEGER PRIMARY KEY,
  ts        TEXT NOT NULL,
  source    TEXT NOT NULL,                   -- ui | cli | scheduled | extension
  actor     TEXT,
  action    TEXT NOT NULL,
  subject   TEXT NOT NULL,
  before    TEXT,
  after     TEXT,
  workspace_id TEXT
);

-- Module update tracking (see §14)
CREATE TABLE module_updates (
  module_id     TEXT NOT NULL,               -- asset_id or system module name
  module_type   TEXT NOT NULL,               -- asset | docs | mcp_config | app
  current_version TEXT NOT NULL,
  latest_version  TEXT,
  last_checked  TEXT NOT NULL,
  last_updated  TEXT,
  update_strategy TEXT NOT NULL DEFAULT 'scheduled',  -- scheduled | webhook | manual
  rollback_version TEXT,
  status        TEXT NOT NULL DEFAULT 'ok',  -- ok | updating | failed | rolled_back
  PRIMARY KEY (module_id, module_type)
);
```

**Blob store:** Large files (eval log output, asset content snapshots, pre-update rollback copies) are stored content-addressed on disk at `%APPDATA%/ai-ide-hub/blobs/<sha256[0:2]>/<sha256>.bin`. The `eval_runs.log_ref` and similar fields store the hex SHA-256 of the blob. A background GC task deletes unreferenced blobs older than 90 days. The blob store is never put in SQLite (`BLOB` columns).

Migrations live under `src-tauri/crates/registry/migrations/` and are applied on startup via `sqlx::migrate`.

---

## 6. Core Subsystems

### 6.1 IDE Adapters

```rust
pub trait IdeAdapter: Send + Sync {
    fn id(&self) -> &str;
    fn detect(&self) -> DetectionResult;

    // Asset install/uninstall (skills, prompt packs, rules, etc.)
    fn install(&self, asset: &Asset, strategy: InstallStrategy) -> Result<InstallReport, AdapterError>;
    fn uninstall(&self, asset_id: &str) -> Result<(), AdapterError>;
    fn list_installed(&self) -> Vec<InstalledRef>;
    fn supported_kinds(&self) -> &[AssetKind];
    fn install_path(&self, kind: AssetKind) -> PathBuf;
    fn supports_symlinks(&self) -> bool;
    fn adapt_asset(&self, asset: &Asset) -> Result<AdaptedAsset, AdapterError>;

    // MCP config management (V1 scope — see §6.6)
    fn mcp_config_path(&self) -> Option<PathBuf>;
    fn read_mcp_config(&self) -> Result<McpConfig, AdapterError>;
    fn write_mcp_server(&self, server: &McpServerEntry) -> Result<(), AdapterError>;
    fn remove_mcp_server(&self, server_id: &str) -> Result<(), AdapterError>;
    fn list_mcp_servers(&self) -> Result<Vec<McpServerEntry>, AdapterError>;
    fn verify_mcp_binary(&self, server: &McpServerEntry) -> Result<BinaryVerification, AdapterError>;
}

pub enum InstallStrategy {
    Symlink,
    Copy,
    Auto,   // try Symlink, fall back to Copy on any error
}

/// Forward-compatible MCP server entry. V1 only writes/reads `Stdio`
/// transports; `Http` and `Sse` variants are stubbed for V2 supervisor
/// (§21.2) which will let any IDE point at the hub's unified endpoint.
pub struct McpServerEntry {
    pub id: String,                    // namespace, e.g. "github", "firecrawl"
    pub asset_id: Option<String>,      // hub asset that registered this server
    pub transport: McpTransport,
    pub env_refs: Vec<KeychainRef>,    // names of secrets to inject at write time
}

pub enum McpTransport {
    /// V1: each IDE points at its own local server binary.
    Stdio {
        command: PathBuf,
        args: Vec<String>,
        cwd: Option<PathBuf>,
    },
    // V2: IDEs point at the hub's unified endpoint instead of the binary directly.
    // See §21.2.
    // Http { url: String, headers: HashMap<String, String> },
    // Sse  { url: String, headers: HashMap<String, String> },
}

pub struct BinaryVerification {
    pub resolved_path: Option<PathBuf>,
    pub executable: bool,
    pub version: Option<String>,
    pub issues: Vec<String>,
}
```

The `McpTransport` enum is single-variant in V1 but designed to expand to `Http` / `Sse` in V2 without breaking the trait signature. The `// V2:` comments in the enum body are the marker convention from §21.1.

**V1 implementations:** `ClaudeCode`, `Codex`, `Antigravity`, `VSCodeCopilot`.

> **Antigravity note:** Antigravity's internal config paths, supported skill formats, and workflow manifest schema must be confirmed against official Antigravity documentation or direct integration testing before development begins on this adapter. If Antigravity does not expose stable public integration paths prior to V1 development start, the adapter ships as a stub that informs the user which file placements to do manually, rather than blocking the V1 milestone.

**V1.1 implementations:** `Cursor`, `Windsurf`, `Cline`, `RooCode`, `ClaudeDesktop`, `MSCopilot`.

Each adapter is a unit-testable module. Detection logic, install-path resolution, format translation, and symlink/copy behavior must be covered by `cargo test` plus install-path matrix tests (tiered — see §6.5).

### 6.2 Install Strategy: Symlink-First

The hub defaults to **symlink installation**. Assets live in the hub's central repository (`%APPDATA%/ai-ide-hub/assets/`); per-IDE directories receive symlinks pointing into that canonical store.

Benefits: one canonical copy, instant cross-IDE consistency, zero disk duplication for identical assets.

**Fallback to copy** occurs automatically when:
- The target filesystem does not support symlinks (e.g., some Windows configurations, network drives).
- The symlink creation fails due to permissions.
- The user has set `install_strategy: copy` in the asset manifest or in Settings.
- The IDE detects a broken symlink and the Doctor auto-fix triggers a re-copy.

The `installations` table records `install_strategy` so Doctor knows whether to re-link or re-copy during drift remediation.

```rust
impl IdeAdapter for ClaudeCode {
    fn install(&self, asset: &Asset, strategy: InstallStrategy) -> Result<InstallReport, AdapterError> {
        let target_path = self.install_path(asset.kind);
        let source_path = hub_asset_path(asset);
        match strategy {
            InstallStrategy::Symlink => symlink_asset(source_path, target_path),
            InstallStrategy::Copy => copy_asset(source_path, target_path),
            InstallStrategy::Auto => {
                symlink_asset(source_path.clone(), target_path.clone())
                    .or_else(|_| copy_asset(source_path, target_path))
            }
        }
    }
}
```

### 6.3 Conflict Resolution

Conflicts are detected at install time and resolved explicitly — never silently. Three conflict classes:

#### 6.3.1 MCP Server Name Collision

Two assets both declare an MCP server with the same tool namespace (e.g., both a community `github` asset and an official Composio `github` integration).

- **Detection**: at install time, query `SELECT * FROM installations WHERE target = ? AND tool_namespace = ?`.
- **Resolution options** (surfaced as a modal with three buttons):
  1. **Keep existing**: new asset's MCP server is not registered; asset installs but its MCP is disabled until user resolves.
  2. **Replace**: uninstall existing MCP registration; install new one.
  3. **Rename new**: user supplies an alternate namespace (e.g., `github-composio`). Asset manifest is updated locally.
- **Post-resolution**: recorded in `install_conflicts` with resolution type. Doctor monitors for `status = conflict`.

#### 6.3.2 Skill ID Collision

Two assets with the same `id` field (e.g., two forks of `frontend-design` from different sources).

- **Detection**: `SELECT id FROM assets WHERE id = ?` at import time.
- **Resolution options**:
  1. **Keep existing** (skip import).
  2. **Replace** (version bump; old version preserved in blob store for rollback).
  3. **Import as fork** (auto-suffix: `frontend-design-v2`, user can rename).
- Collisions from the same source URL but differing content hashes are treated as a **version conflict** and go through a diff view before resolution.

#### 6.3.3 Install Path Collision

Two assets targeting the same file path on disk (e.g., both write to `.vscode/instructions.md`).

- **Detection**: before writing, check if the target path exists and is not owned by this asset.
- **Resolution options**:
  1. **Merge** (if the format supports it, e.g., appending to a rule file with a comment header).
  2. **Replace** (overwrite; old content backed up to blob store).
  3. **Abort install**.
- All resolutions logged to `audit_log` and `install_conflicts`.

### 6.4 Autodetect

`adapters::detection::detect_all()` runs every adapter's `detect()` in parallel using Tokio. Returns a `DetectionReport` with one entry per IDE containing: `installed`, `version`, `install_path`, `config_path`, plus a structured `not_found_reason` when negative (which exact paths were probed and why each missed). Cached for 60 seconds; invalidated by Settings changes or user-triggered refresh.

### 6.5 Install-Path Verification Tests (Tiered CI)

JSON-driven matrix under `tests/install-paths/`. One file per `(asset, target, platform)`:

```json
{
  "asset": "frontend-design",
  "target": "claude-code",
  "platform": "win32",
  "expected_path": "%USERPROFILE%/.claude/skills/frontend-design",
  "expected_files": ["SKILL.md", "scripts/", "resources/"],
  "expected_frontmatter": { "name": "frontend-design", "version": ">=1.0" },
  "post_install_check": "claude --list-skills | grep frontend-design",
  "tier": "smoke"
}
```

**Tiered execution** (prevents the 10,000+ test matrix from blocking every commit):

| Tier | Scope | When |
|---|---|---|
| `smoke` | ~50 representative triples (1 asset per kind × 4 adapters × 4 platforms) | Every commit / PR |
| `extended` | All V1 assets × 4 adapters × 4 platforms | Nightly |
| `full` | 250+ assets × all adapters × all platforms | Weekly / pre-release |

`Doctor::verify_install` runs the `smoke` tier at runtime. CI gates on `smoke` for PRs and `extended` for main branch merges.

### 6.6 MCP Configuration Management

V1 manages MCP **configuration**: it reads each IDE's MCP config file, writes server entries with credential injection, verifies the declared server binaries exist and are executable, and surfaces issues in Doctor. The hub does **not** spawn or supervise MCP servers in V1; each IDE continues to launch its own. The MCP process supervisor and unified endpoint are a V2 capability — see §21.2 for full design.

The user-facing story: *"The hub configures your MCP servers so you don't do it in four places. Each IDE still runs its own."* This is a complete feature on its own, addressing the §2 pain point ("Re-configuring the same MCP servers inside every tool's settings").

#### 6.6.1 Per-IDE Config Formats

V1 adapters know each IDE's MCP config format and well-known location:

| IDE | Config file | Format | Notes |
|---|---|---|---|
| Claude Code | `~/.claude/mcp_servers.json` (or `~/.claude/config.json` `mcpServers` key) | JSON | Stdio-only entries |
| VS Code Copilot | `.vscode/mcp.json` (workspace) and `~/.vscode/mcp.json` (user) | JSON | Workspace overrides user |
| Codex | `~/.codex/config.toml` `[mcp.servers.<id>]` sections | TOML | New format as of Codex CLI updates |
| Antigravity | `~/.gemini/antigravity/mcp_servers.json` (subject to confirmation per §6.1 Antigravity note) | JSON | |

Each adapter implements `read_mcp_config()`, `write_mcp_server()`, `remove_mcp_server()`, and `list_mcp_servers()` against its own format. The internal canonical type is `McpServerEntry` (§6.1); adapters translate to and from native format.

#### 6.6.2 Write Pipeline

When the user installs an MCP server via the catalog, or edits one in the Control Plane → MCP tab:

```
1. Parse the asset manifest's MCP server declarations.
2. For each target IDE the user has selected:
     a. Resolve binary path:
          - Try $PATH lookup
          - Try platform-specific install paths (e.g., npm global, pip user)
          - Try the asset's bundled bin/ directory
     b. Verify the binary is executable; capture version if --version succeeds.
     c. Resolve env_refs (KeychainRef list) into concrete env values from
        the OS keychain (read at write-time, NOT stored in the IDE config).
     d. Compose an McpServerEntry { id, transport: Stdio { command, args, cwd }, env: <resolved> }.
     e. Call adapter.write_mcp_server(entry):
          - Read existing config (preserve unrelated entries verbatim).
          - Merge the new entry under the server's id, overwriting any prior version.
          - Write back atomically (write-temp-then-rename) with permission preservation.
          - Surface conflict if a different asset already owns this id (see §6.3).
3. Record the install in `installations` (kind = mcp-server, target = <ide>, status = installed).
4. Emit audit_log entry { action = mcp_write, subject = <ide>:<server_id> }.
```

The keychain read happens at **write time**, not at every IDE launch. This is a deliberate trade-off: the secret lands in the IDE's config file (typically with user-only permissions, like `~/.claude/mcp_servers.json` mode 0600 on macOS/Linux), which is no worse than the user manually editing in the secret. Without process supervision, the hub cannot intercept the IDE→server connection to inject secrets at runtime; that becomes possible only when V2 supervisor lands.

> **Doctor warns** if any IDE config containing injected secrets has world-readable permissions. Auto-fix: chmod the file to user-only.

#### 6.6.3 Read / List

`adapter.list_mcp_servers()` returns the current contents of the IDE's config — including entries the hub didn't write. The Control Plane → MCP tab displays:

- Servers the hub installed (full metadata, install controls)
- Servers the hub didn't install ("foreign" — read-only display, "Adopt into Hub" button to bring them under management)

This matters: users with existing MCP setups don't lose them when they install the hub. The hub becomes additive, not replacing.

#### 6.6.4 Binary Verification

`adapter.verify_mcp_binary(entry)` returns `BinaryVerification` (§6.1) with:

- `resolved_path` — actual path on disk after $PATH/install-path search; `None` if not found.
- `executable` — file is executable for the current user.
- `version` — stdout of `<binary> --version` if it succeeds; ignored on failure.
- `issues` — list of human-readable problems (e.g., "binary found but not executable", "version mismatch with manifest declared version").

Verification runs at install-time, on-demand from Doctor, and on Doctor's 30-minute background pass. Issues surface in the MCP control plane and trigger Doctor warnings.

#### 6.6.5 Composio Integration in V1

A single **Connect with Composio** button in Settings handles the OAuth flow:

```
1. User clicks Connect → opens browser to Composio's OAuth start URL.
2. User completes consent in browser.
3. Composio redirects to localhost callback with auth code.
4. Hub exchanges auth code for session token.
5. Token written to keychain under `composio.session`.
6. Hub iterates over installed MCP server configs that declare
   `requires.secrets: [composio.session]`:
     - For each (asset_id, target) pair, re-run write pipeline (§6.6.2)
       with the new token.
   - Audit log records the mass re-write as a single `composio_token_rotated`
     event with the list of updated configs.
```

When the Composio token expires, Doctor catches the next failed verify (Composio `/me` call) and offers a one-click **Re-Connect with Composio** that repeats steps 1-6.

#### 6.6.6 Forward Compatibility for V2 Supervisor

The trait surface and `McpServerEntry` shape are designed so V2 can add the unified endpoint without breaking V1 callers:

- **`McpTransport`** is a single-variant V1 enum (`Stdio`) with `Http` / `Sse` variants stubbed (§6.1). When V2 lands, the same `write_mcp_server()` signature accepts entries that point IDEs at the hub's `localhost:7474` endpoint instead of the binary directly.
- **`env_refs`** are stored as keychain references in `McpServerEntry`, not as resolved secrets. V1 resolves at write time; V2 supervisor resolves at process-spawn time. Same data model both ways.
- **Adapter responsibility** stays bounded: the adapter never spawns or talks to MCP servers, in either V1 or V2. In V1 the IDE talks to the binary directly. In V2 the IDE talks to McpHost which talks to the binary. The adapter's job is only ever to write the right config.

This means the V2 supervisor can be a strict addition: a new `crates/runtime/mcp/` module, a new "use unified endpoint" toggle in Settings, and the existing `McpTransport` enum gains used variants. No existing call sites change.

#### 6.6.7 V1 Doctor Checks for MCP Config

(See §9 for full Doctor coverage; these are the V1 MCP-specific checks.)

- Each IDE's MCP config file exists and is parseable as JSON/TOML.
- No required fields are missing per the IDE's MCP schema.
- Every server entry's binary resolves and is executable.
- Every secret reference in `env_refs` resolves to a value in the keychain.
- The Composio session token is not expired (check `expires_at` metadata stored alongside the keychain ref, without decrypting the secret itself).
- File permissions on configs containing secrets are user-only.
- No two servers across the same IDE's config use the same id (collision sanity check in case of manual editing outside the hub).

Auto-fixes V1:
- Re-run write pipeline to repair a malformed entry.
- Re-resolve binary path if `which` discovers it in a new location after a $PATH change.
- Chmod permissions to user-only.
- Re-trigger Composio OAuth on expired token.

V2 adds process-health auto-fixes (restart server, kill zombies, port re-bind) — see §21.2.

### 6.7 Secrets and Composio

`governance::secrets` stores no secret values. It stores keychain references in SQLite and reads actual secrets from the OS keychain at use time: Windows Credential Manager, macOS Keychain, libsecret on Linux via the `keyring` crate.

**Secrets table NULL fix:** global secrets (not scoped to any asset) use `asset_id = '__global__'` as the sentinel value. This avoids SQLite's `NULL != NULL` primary key behavior where multiple rows with `asset_id = NULL` could coexist silently.

**Composio integration:** a single **Connect with Composio** button in Settings handles the OAuth flow and stores the token in keychain under `composio.session`. MCP servers declaring `requires.secrets: [composio.session]` receive only that reference at spawn time. Per-asset secret scoping is enforced at the process boundary.

### 6.8 Install from URL / GitHub

Users can add any manifest-compliant asset by pasting a URL into the Catalog header search bar or via **File → Import from URL** (`Ctrl/Cmd+Shift+I`). No separate "Import" wizard screen; the URL field is inline.

**Supported URL patterns:**

| Pattern | Example | Resolved as |
|---|---|---|
| `https://github.com/<user>/<repo>` | `https://github.com/obra/superpowers` | Clones the repo; looks for `asset.yaml` at root |
| `https://github.com/<user>/<repo>/tree/<ref>` | `https://github.com/obra/superpowers/tree/v5.0.7` | Clones at the given ref |
| `https://gist.github.com/<user>/<id>` | `https://gist.github.com/obra/abc123` | Clones the gist; validates single-file skill format |
| `https://<host>/<path>/asset.yaml` | any HTTPS host | Downloads and validates the manifest directly |
| `git@github.com:<user>/<repo>.git` | `git@github.com:obra/superpowers.git` | SSH clone |

**Pipeline (same code path as seed asset import):**

1. **Fetch**: shallow clone (`--depth 1 --single-branch`) for Git URLs; plain HTTPS GET for direct manifest URLs.
2. **Validate**: run `manifest-schema.json` validation. If invalid, surface structured errors (missing fields, wrong types) with the field path highlighted.
3. **Security scan**: run `codex-plugin-scanner` on the cloned content. Flag but do not block on scan warnings (user sees yellow badge + details).
4. **Register**: insert into `assets` table with `source = 'url-import'` and `trust_tier = 'experimental'` (upgradeable to `community` post-scan).
5. **Offer install**: present the multi-target install dialog with the registered asset pre-selected. User selects targets; install proceeds via the normal §6.2 symlink-first path.

**Error states:**

- Git clone fails (network, auth): actionable error with the git error output surfaced.
- No `asset.yaml` found at repo root: suggest the user check the repo README or provide a subdirectory path via `?path=<subdir>` query parameter.
- Manifest validation fails: inline error with the specific validation failures listed.
- Scanner returns high-severity findings: confirmation dialog before proceeding ("This asset has unresolved security findings. Install anyway?").

**CLI equivalent:** `hub import --url https://github.com/obra/superpowers`

---

## 7. Skill Management

> This section replaces the original auto-improvement loop (§9.3 of v1.0), which is deferred to V2. V1 focuses on manual skill authoring, editing, and cross-IDE compatibility — with a streamlined copy workflow for AI-assisted improvement outside the hub.

### 7.1 Manual Editing in Workbench

The Workbench provides a Monaco editor (full syntax highlighting and validation for YAML, Markdown, JSON) with:

- **Left pane**: file tree of the active asset directory.
- **Right pane**: Monaco editor with frontmatter validator (inline warnings for schema violations), real-time character/token count, and a sidecar `evals.yaml` panel.
- **Format validation**: on save, the manifest is validated against `manifest-schema.json`. Errors block save with inline highlighting.
- **Diff view**: when editing an installed asset, a diff against the registered catalog version is shown persistently.
- **Save → auto-register**: saving a modified asset in Workbench updates its registry row (new content hash, bumped patch version) and logs to `audit_log`.
- **Revert**: one-click revert to the cataloged version (or any previous version stored in blob store).

### 7.2 Copy Skill + Import from Clipboard (V1 Round-Trip Mechanism)

This is the **primary V1 round-trip workflow** for AI-assisted skill improvement. There is no filesystem watcher in V1 (deferred to V1.1, §21.10.5) — Copy + Import is the complete loop.

The **Copy Skill** button is a first-class action on every Catalog card and Workbench toolbar. It copies the full skill content (formatted for the current selection of IDE target) to the clipboard as Markdown.

**Full round-trip workflow:**
1. User selects asset in Catalog; clicks **Copy Skill**.
2. Hub presents a target selector: "Copy for: Claude Code | Codex | VS Code Copilot | Antigravity | Plain Markdown."
3. Content is formatted/adapted for the selected target (see §7.4) and copied to clipboard.
4. User pastes into their IDE conversation (Claude Code, Codex, Cursor, etc.).
5. User instructs their AI assistant: "Improve this skill based on [feedback]."
6. AI assistant returns an improved skill. User copies the result.
7. User switches back to the hub; clicks **Import from Clipboard** in the Workbench toolbar.
8. Hub parses the pasted content, extracts frontmatter, validates against the manifest schema, and presents a diff against the existing catalog version.
9. User reviews the diff and confirms. Hub updates the registry (new content hash, bumped patch version, logged to `audit_log`) and offers one-click re-installation to all active targets.

This workflow is intentionally explicit at step 8 — requiring a human diff review before overwriting a registered skill is a deliberate safety gate. The V1.1 filesystem watcher automates steps 6–8 but preserves the same diff-and-confirm step.

**Import from Clipboard** also accepts:
- Freshly authored skills (no prior catalog version — treated as a new registration).
- Skills authored in any supported format (the hub normalises to `asset.yaml` + `SKILL.md` internally).
- Partial frontmatter — hub prompts for missing required fields before registering.

### 7.3 Skill Creator v2 Integration

Skill Creator v2 is a Claude skill (authored for Claude Code). The hub's V1 integration has two modes. **There is no filesystem watcher in V1** — users use the Copy Skill + Import from Clipboard workflow (§7.2) as the round-trip authoring mechanism. The filesystem watcher is deferred to V1.1 (§21.10.5).

**Companion mode (primary V1 path):** User opens Claude Code, runs the Skill Creator v2 skill, and authors or refines a skill through Claude's conversation interface. When satisfied, the user copies the resulting skill content and uses **Import from Clipboard** in Workbench (§7.2) to register the updated version in the hub. This gives full round-trip authoring without requiring a live filesystem connection between the IDE and the hub.

**Custom mode (for non-Claude target authoring):** When a user wants to create a new skill for Codex or VS Code Copilot specifically, Workbench launches a Monaco editor pre-populated with the correct format template for that target. Skill Creator v2 logic is not invoked; the user authors directly with frontmatter validation hints and the cross-IDE compatibility checker (§7.4) inline.

> **V1.1 — Watch-and-sync (§21.10.5):** When the filesystem watcher lands in V1.1, Claude Code becomes the primary authoring surface and the hub auto-detects new/modified skills written to `~/.claude/skills/` (and OS equivalents), validates them, and offers cross-IDE installation via a tray notification. All changes will be logged to `audit_log`. The V1 Copy/Import workflow remains available alongside the watcher.

### 7.4 Cross-IDE Compatibility Layer

When a skill authored in `SKILL.md` format (native Claude format) is installed to a non-Claude IDE target, `adapters::<target>::adapt_asset()` performs format translation:

| Source format | Target IDE | Transformation |
|---|---|---|
| `SKILL.md` | VS Code Copilot | Extract instructions to `.github/copilot-instructions.md`; strip Claude-specific directives |
| `SKILL.md` | Codex | Reformat as Codex plugin manifest JSON + behavior description; verify required fields |
| `SKILL.md` | Antigravity | Map to Antigravity workflow format; flag unsupported capabilities |
| `SKILL.md` | Cursor | (V1.1) Map to `.cursorrules` format |

**Compatibility checking before install:**
1. Parse source skill; extract capabilities list.
2. Check each capability against the target IDE's supported capability matrix (maintained in `src-tauri/crates/adapters/src/compatibility_matrix.toml`).
3. Unsupported capabilities: warn user with specific items, offer to install with reduced capability set, or abort.
4. Partially compatible: badge the installed asset as "Adapted — some features unavailable" in Catalog.

The `asset.yaml` `compatibility.adaptable_to` field documents which targets have been verified by the asset author. Unverified adaptations show a yellow warning badge.

---

## 8. Modularity and Extensibility

### 8.1 Two Distinct Layers

**Layer 1: User feature toggles (no recompile).** First-run onboarding and Settings expose three checklists:

1. *Which IDEs do you use?* (4 V1 items; 10 items in V1.1)
2. *Which asset kinds do you want to manage?* (9 items from §5.1)
3. *Which advanced subsystems?* (MCP runtime, Composio, eval harnesses, telemetry, sandboxing)

Selections stored in `%APPDATA%/ai-ide-hub/config.toml`. Each subsystem checks its flag at startup; `useFeature(flag)` hook in React; disabled subsystems unload cleanly.

**Layer 2: Third-party extensions (load-time pluggable, WASM only in V1).** Five extension points:

| Extension point | Adds | Trait |
|---|---|---|
| `adapter` | New IDE | `IdeAdapter` |
| `marketplace-source` | New asset registry | `MarketplaceSource` |
| `asset-kind` | New asset type | `AssetKindHandler` |
| `eval-harness` | New eval method | `EvalHarness` |
| `runtime` | Alternate runtimes/transports | `RuntimeProvider` |

**V1: WASM only.** Extensions are WASM components loaded via `wasmtime`. Native dylib extensions are deferred to V2 and will require explicit user consent + enhanced documentation. WASM provides sandbox safety and cross-platform compatibility without ABI instability. Manifests must be signed with `ed25519`; unsigned extensions show a yellow warning requiring user approval.

### 8.2 Plugin SDK (V1 — Internal First; Public Release V1.1)

The `ai-ide-hub-sdk` crate is **not published to `crates.io` in V1**. It is developed and used internally to author extensions that the hub team ships as part of the app. The public `crates.io` release is explicitly deferred to V1.1 (§21.10.6).

**Rationale:** publishing an SDK before the extension point interfaces have stabilized under real internal use creates community expectations that are costly to break. `0.x` semantics buy some latitude, but community authors will still build on whatever ships — premature publication creates upgrade pain.

**V1 graduation criteria (must be met before V1.1 publishes `0.1.0`):**

1. The hub team has authored at least three production extensions through the SDK that run in the shipped V1 binary.
2. The extension point interfaces have not needed breaking changes for at least two V1 patch releases.
3. A concrete stability document is written into `docs/extensions/stability.md` documenting which interfaces are considered stable vs. experimental.

The five `extensions-samples/` repos are written in V1 as internal dogfood and serve as documentation templates once the SDK goes public in V1.1.

### 8.3 Cargo Features

```toml
[features]
default = ["all-v1-adapters", "mcp-runtime", "composio", "evals", "telemetry"]
all-v1-adapters = ["claude-code", "codex", "antigravity", "vscode-copilot"]
claude-code = []
codex = []
antigravity = []
vscode-copilot = []
# V1.1
cursor = []
windsurf = []
cline = []
roocode = []
claude-desktop = []
ms-copilot = []
```

Public installers ship with the full feature set. Power users can compile lighter binaries.

---

## 9. Doctor, Diagnostics, and In-App Documentation

### 9.1 Doctor Engine

```rust
pub trait HealthCheck: Send + Sync {
    fn id(&self) -> &str;
    fn category(&self) -> Category;
    fn check(&self) -> Diagnosis;
}

pub struct Diagnosis {
    pub severity: Severity,               // ok | info | warn | error
    pub summary: String,
    pub detail: String,
    pub remediation: Option<Remediation>,
    pub docs_link: Option<DocId>,
    pub auto_fix: Option<AutoFixFn>,
}
```

### 9.2 Check Categories

**IDE (per V1 adapter):**
- Adapter detects IDE (binary found at expected path).
- Install path writable by current user.
- Symlink permissions sufficient (Windows requires developer mode or elevated privileges).
- IDE version is a supported version (warn on unsupported; block on known-incompatible).
- Installed skills are visible to IDE (`detect()` return includes them).

**Asset:**
- Files present at install path.
- Frontmatter valid against schema.
- Content hash matches catalog record.
- Smoke test passes.
- Adapted skill: capabilities match the installed format's supported set.
- Symlink target exists (detect drift when source asset is moved or deleted).

**MCP (expanded — highest Doctor priority):**
- Each registered server has status `alive` (ping within 5 seconds).
- Heartbeat responsive (ping round-trip < 500ms; warn if > 1000ms).
- Stdio buffers not growing unboundedly (deadlock indicator).
- No zombie processes from previous hub sessions.
- Unified endpoint bound (`localhost:[PORT]/mcp` responds to OPTIONS).
- Each server responds to `tools/list` within 5 seconds.
- All declared tools are registered and callable.
- Tool namespace collisions detected and flagged.
- Port 7474 (or configured port) not in conflict with another process.
- MCP event log: crash rate per server over last 24 hours (warn if > 3 crashes).
- Response sizes: flag any server with >50KB average response (token optimizer should be enabled).

**Secrets:**
- Keychain accessible (no locked keychain on macOS, credential store accessible on Windows).
- Every `requires.secrets` item resolvable at runtime.
- Composio token not expired (check expiry without decrypting; use stored metadata).
- No secrets stored outside keychain (scan config files for common API key patterns as a safety check).

**Filesystem:**
- Asset repository directory writable.
- No orphaned symlinks (targets that no longer exist in the blob store).
- Free disk space > 500MB (warn); < 100MB (error).
- Blob store GC not blocked (check last GC timestamp).

**Network:**
- Marketplace endpoints reachable (one ping per configured source, cached 5 minutes).
- GitHub API rate limit not exhausted (check `X-RateLimit-Remaining`; warn if < 100).
- Composio endpoint reachable if Composio is enabled.

### 9.3 Auto-Fix Library

Every `Diagnosis` may carry an `AutoFixFn`. V1 built-in fixes:

- Re-symlink + Doctor-triggered install when a skill is installed but invisible to IDE.
- Re-pull and reset config when an MCP server keeps crashing (pull latest from source, overwrite config).
- Restart McpHost when port binding is lost.
- Kill orphaned MCP child processes from a previous hub session.
- Relocate to canonical Windows path when wrong path detected.
- Drift resolver: diff installed file against cataloged version; prompt revert / accept / fork.
- Re-run Composio OAuth flow when token is expired.
- Trigger blob store GC when disk space is low.
- Repair broken symlink: re-create symlink or fall back to copy.

Every auto-fix:
1. Runs a `--dry-run` simulation first when invoked from UI (shows what would change).
2. Requires explicit user confirmation for destructive actions.
3. Logs to `audit_log` with before/after state.

### 9.4 Doctor Surfaces

Three access surfaces:
- **CLI**: `hub doctor [--category mcp|ide|asset|secrets|fs|network] [--json]`
- **UI**: Control Plane → Doctor tab. Structured severity tree; inline auto-fix buttons.
- **Background**: every 30 minutes, errors surface to the system tray. MCP crashes surface immediately.

### 9.5 In-App Documentation

Source: MDX files in `docs/` bundled via `include_dir!`. Rendered in-app. Same files render to the public OSS website.

```
docs/
├── getting-started/
├── concepts/
├── ide-targets/                    (4 V1 + 6 V1.1 targets)
├── subsystems/
│   ├── mcp-runtime.mdx             deep coverage of §6.6 design
│   ├── doctor.mdx
│   ├── token-optimizer.mdx
│   └── skill-creator.mdx
├── reference/
├── extensions/
│   └── stability.md                SDK graduation criteria
└── troubleshooting/
    ├── mcp-common-errors.mdx       maps each HubMcpError code to fix steps
    └── install-failures.mdx
```

Three access patterns:
1. `Cmd/Ctrl+K` fuzzy search over docs + catalog + commands.
2. `?` icon on every panel deep-links to the relevant doc page.
3. Doctor errors include `docs_link` to the exact page anchor.

---

## 10. Eval Harnesses

**V1 scope: schema and data model only.** The `eval_runs` table and `EvalHarness` trait are declared in V1 to ensure V2 can add harness execution without a breaking migration. V1 does **not** run any eval harnesses. All catalog sort-by-eval-score and token-optimizer impact display in V1 use `evals.composite_score` values baked into seed asset manifests at curation time — no runtime execution required.

Harness execution is deferred to V2 where it powers the auto-improvement loop (§21.5). The auto-improvement loop — candidate generation, E2B execution, human diff approval — requires the full eval pipeline and is out of scope for V1.

### 10.1 Trait (declared in V1, executed in V2)

```rust
pub trait EvalHarness: Send + Sync {
    fn id(&self) -> &str;
    fn supported_kinds(&self) -> &[AssetKind];
    async fn run(&self, asset: &Asset, dataset: &EvalDataset) -> EvalResult;
}
```

The trait is declared and the `eval_runs` table exists in V1 so the registry layer compiles cleanly and V2 can insert harness impls without schema migrations. No `EvalHarness` impl ships in V1.

### 10.2 V2 Harnesses (design preview)

When V2 ships harness execution, the planned harnesses are:

- `skill-prompt-eval`: runs a skill against `(input, expected_signal)` pairs; scores via LLM-as-judge. Starter dataset: 20 skills × 5–10 fixtures each.
- `mcp-tool-eval`: calls MCP tools with fixture inputs; asserts shape and latency.
- `prompt-pack-eval`: coherence and format compliance.
- `agents-md-eval`: convergence-time comparison (with vs. without AGENTS.md).

Datasets live at `assets/<id>/evals/` for small fixtures or in the content-addressed blob store for large ones.

### 10.3 V1 Eval Results Usage

V1 uses **static seed scores** from manifests (`evals.composite_score`) for: Catalog sort-by-eval-score and token optimizer impact display. Doctor does not emit "asset score regressed" alerts in V1 (no baseline to compare against). User-facing eval benchmarks in the asset detail pane show the seed score with a "last evaluated: `<date>`" label from the manifest.

---

## 11. MCP Event Logging

**V1 scope: table declared, not populated.** The `mcp_events` table is created in V1's schema migration so V2 can add rows without a schema change. V1 never populates it — there is no MCP process supervisor in V1 (§21.2), so no MCP tool calls are visible to the hub at the runtime level. The table is not removed on startup; it simply remains empty until V2.

The Acceptance Criteria for V1 do **not** include MCP event log population checks; those belong to V2 MCP supervisor ACs.

### 11.1 Why Not Full Payload Logging

The original v1.0 spec logged every MCP tool call with a `log_blob BLOB` directly in SQLite to power the auto-improvement loop. This approach has two compounding problems:

1. **Database bloat**: MCP tool responses frequently include large code blocks, base64-encoded images, or paginated data. Logging every payload can cause the SQLite database to reach gigabytes within days of active use, degrading catalog query performance for the entire UI.
2. **The primary consumer (auto-improvement) is V2**: without candidate generation and the improvement pipeline, full payload logging has no justified consumer.

### 11.2 V2 Lightweight Solution (design preview)

When V2 ships the MCP process supervisor, the `mcp_events` table will store metadata only:

| Column | Purpose |
|---|---|
| `server_id` | Which MCP server handled the call |
| `tool_name` | Which tool was invoked |
| `status` | ok / error / timeout / crash |
| `latency_ms` | Response time for performance tracking |
| `input_tokens` | Token count of the tool call input |
| `output_tokens` | Token count of the response (post-optimization) |
| `error_code` | Structured error type if failed |
| `expires_at` | 30-day TTL for automatic purge |

This metadata powers V2 Doctor alerts (crash rates, latency regressions), token optimizer impact display, popularity scoring, and aggregate telemetry (local only).

### 11.3 Retention and Cleanup (V2)

A background Tokio task runs nightly:

```sql
DELETE FROM mcp_events WHERE expires_at < datetime('now');
```

The `idx_mcp_events_expires` index makes this O(deleted rows), not O(total rows). Maximum table size at 10,000 calls/day × 30 days × ~200 bytes/row ≈ 60MB — well within acceptable SQLite performance bounds.

### 11.4 V2 Full Logging Path

When the auto-improvement loop is built in V2, full request/response payloads will be stored in the content-addressed blob store (not SQLite), with `mcp_events.log_ref` pointing to the blob SHA-256. V1 already includes a nullable `log_ref` column stub ready for this, but never populates it.

---

## 12. UX, Security, and Governance

### 12.1 Primary Screens

**Catalog** (default landing): full-text search bar (doubles as URL-import input — see §6.8) + filter chips (kind, IDE target, capability, trust tier, popularity range, optimizer compatibility, compatibility status). Each **IDE target filter chip** shows a per-IDE health badge (healthy / warning / error) reflecting the current Doctor state for that adapter, so issues are visible during everyday browsing, not only on the Doctor tab. Card grid: name, author, stars, downloads, composite eval score, installed status, compatibility badge. Sort: relevance / stars / downloads / recently-updated / eval-score / least-context-cost. Right detail pane: rendered `SKILL.md` + `README.md` + screenshots + multi-target install button + Copy Skill button.

**Workbench**: Monaco split-pane. Left tree: active asset file structure. Right: editor + frontmatter validator + eval score display (static seed score in V1) + preview pane. New Skill launches Skill Creator v2 in Companion mode (see §7.3). Import from Clipboard action. Build / Validate / Publish action bar.

**Control Plane** (four tabs):
- *Doctor*: structured health tree, severity-colored, with auto-fix buttons inline and deep-links to docs.
- *Matrix*: the **"Installed Where" view** — assets on rows, IDE targets on columns, each cell color-coded: green (installed and passing smoke test), yellow (installed but drifted / broken), red (not installed). Filter row by asset kind or name. Click any cell to navigate to the asset detail or trigger install/repair. Mirrors the `installations` table state in real time.
- *MCP*: per-IDE MCP config status, server binary resolution results, credential injection state, namespace conflict warnings. (No running-process controls in V1 — those are V2 §21.2.)
- *Updates*: per-module update status, pending updates, update history, rollback buttons. (See §14.)

**Settings**: features, IDEs, secrets, theme, optimizer aggressiveness, update schedule, audit log export. **Export / Backup as ZIP** button (see §14.5) lives at the bottom of this screen.

**Onboarding** (first-run wizard): IDE detection → enable features → connect Composio (optional) → Skills-Manager migration (if detected) → install first skills. Target: <90 seconds for a fresh user with no prior tools installed.

**Command Palette** (`Cmd/Ctrl+K`): fuzzy search over docs + catalog + commands. Includes "Import from URL…" command that focuses the Catalog search bar in URL-import mode.

**Theming requirements (visual specifics deferred to `ui-ux-pro-max` design phase):**
- **Light mode** and **dark mode** both fully supported, switchable from Settings; respect OS preference by default.
- Color palette and typography selection delegated to the design phase. Required outcomes: WCAG AA contrast in both modes, distinguishable focus rings, semantic color tokens (success / warning / error / info) usable by Doctor and Catalog severity badges.
- Theme is implemented via CSS custom properties (`--color-*`, `--font-*`) so future custom themes plug in without code changes.
- The HTML mockup at `Docs/ai-ide-hub-plan.html` is **reference, not requirement** — palette and typography there (warm cream + teal, Cabinet Grotesk + Satoshi) are one example of a working visual system, not a binding choice.

### 12.2 Security Model (Defense in Depth)

1. **Context integrity**: manifests validated against JSON Schema; SKILL.md parsed strict; marketplace content stored content-addressed.
2. **Authentication**: keychain-only secrets; Composio for OAuth; never store API keys in SQLite; per-asset secret scoping at process boundary.
3. **Privilege escalation**: Rust subsystems run least-privileged; MCP processes spawn with restricted env vars; symlink validation rejects paths escaping the configured skills directory.
4. **Supply chain**: `codex-plugin-scanner` on every install; warn on assets unscanned >30 days; signed packages preferred; unsigned assets carry yellow warning badge.
5. **Context overload**: MCP responses >50KB pass through token optimizer or are truncated. (See §6.6.7.)
6. **Extension safety**: WASM extensions run in wasmtime sandbox with restricted capabilities (no filesystem or network access beyond declared permissions).

### 12.3 Governance

- **Audit log**: every install/uninstall/promote/auto-fix/secret-access/update/rollback logged with timestamp, source, actor, before/after. Stored immutable in `audit_log`. Viewable in Settings → Audit Log; exportable as JSON.
- **Trust tiers**: `verified` (signed + scanned + eval'd), `community` (scanned + reviewed), `experimental` (else). Prominent trust badge in Catalog. Settings: "block experimental" toggle.
- **Workspace mode (V2 readiness)**: `workspace_id` column on every applicable table.

---

## 13. Token Optimizer

### 13.1 Placement

`runtime::optimizer` intercepts at four chokepoints:

| Chokepoint | What it sees | What it can compress |
|---|---|---|
| MCP tool responses | Output of every MCP tool call | Truncate, summarize, paginate, dedupe |
| Skill load | `SKILL.md` + scripts + resources at injection | Apply Progressive Disclosure |
| Prompt packs | Slash-command output before model | Strip boilerplate, dedupe, abbreviate |
| Context bundles | Files fed into AGENTS.md/CLAUDE.md scope | Extract relevant ranges instead of full files |

### 13.2 Strategies

| Strategy | Approach | Typical savings | V1 status |
|---|---|---|---|
| Lossless | Dedupe, whitespace normalization, comment stripping | 15–30% | **ON by default** |
| Structural | Section pruning by relevance scoring; pagination; Progressive Disclosure | 30–60% | **V1.1** — see §21.10.4 |
| Compressive | LLMLingua-2-style via small local model | 50–80% | **V2 only** — see §21.4 |

The structural strategy's primary payoff is intercepting MCP tool responses; that chokepoint becomes available once the V2 process supervisor lands (§21.2). Shipping it in V1 without MCP-response access would deliver less than half its design value and couple V1 to V2 scheduling risk.

The compressive strategy requires a local model runtime (model selection — candle vs. mistral.rs vs. remote API — requires a dedicated design spike before V2 implementation begins). Shipping it without resolving this dependency would introduce third-party API latency on every MCP call, which conflicts with the hub's local-first design.

Each strategy is a Rust trait impl. Custom strategies plug in via the SDK (§8.1).

### 13.3 Aggressiveness Slider

Settings → Token Optimizer:
- ON/OFF toggle.
- 0–100% slider. 0 = none. 30–100 = lossless (only strategy in V1). (V1.1 unlocks structural at the higher range; V2 unlocks compressive.)
- Visible "currently active strategies at this level" list.
- Visible "last 7 days: N tokens saved (~$X at Opus pricing)" counter.
- Visible "eval score impact: ±X.X%" measured against installed assets with datasets.
- Per-asset overrides: `optimizer_max_level` in manifest caps the global slider for that asset.

### 13.4 Eval-Coupled Trade-off Display

Every aggressiveness change triggers an eval delta run for installed assets that have datasets. Score impact is displayed in real numbers. If a setting hurts a critical asset's score, a banner suggests a per-asset override.

---

## 14. Auto-Update System

### 14.1 App Binary Updates

The hub uses the Tauri updater plugin for self-updates:

- Checks for updates at launch and once per day.
- Downloads and verifies the update in the background.
- Prompts user to restart and apply update; never applies silently.
- **Rollback**: on first launch after an update, runs a self-check (Doctor smoke suite). If any critical checks fail, surfaces a "Restore previous version" button. Previous binary is retained for 7 days in the blob store.
- Update channel: `stable` (default) or `beta` (opt-in in Settings).

### 14.2 Module Update Types

Different modules warrant different update strategies:

| Module | Strategy | Schedule | Trigger |
|---|---|---|---|
| App binary | Tauri updater | Daily check | Manual restart to apply |
| Seed assets (skills, MCP configs) | Scheduled pull | Weekly | Also on marketplace source webhook |
| In-app documentation (MDX) | Bundled with app binary | On app update | — |
| MCP server configs | Webhook (if source supports) + scheduled | Weekly fallback | Source webhook push |
| IDE adapter logic | Bundled with app binary | On app update | — |
| Security scanner definitions | Scheduled pull | Daily | — |
| Eval datasets | Scheduled pull | Monthly | On-demand in Workbench |

### 14.3 Per-Module Update Scheduling

The `module_updates` table (§5.3) tracks each module's update state. The update scheduler:

1. On startup: read `module_updates`; determine which modules are due for update based on `last_checked` and their `update_strategy`.
2. For `webhook` modules: register the webhook handler; only check on webhook delivery.
3. For `scheduled` modules: queue a background update task for each due module.
4. Updates run sequentially per module to prevent resource contention.
5. Each update creates a rollback record in `module_updates.rollback_version` pointing to the pre-update blob store entry.

### 14.4 Rollback

Every module update that modifies on-disk content:
1. Backs up current content to blob store before applying update.
2. Records `rollback_version` (blob SHA-256) in `module_updates`.
3. On rollback request (Doctor auto-fix or manual from Control Plane → Updates): restores from blob store, reverts `module_updates.current_version`.
4. Logs to `audit_log`.

Rollback is available for 30 days post-update (after which the blob is GC'd unless pinned).

### 14.5 Export / Backup as ZIP

Settings → **Export / Backup** button produces a single timestamped `.zip` file containing everything needed to restore or migrate the hub to another machine.

**ZIP contents:**

| Path in ZIP | What it contains |
|---|---|
| `database/hub.sqlite` | Full SQLite database (all tables) |
| `assets/` | All installed asset files (symlink targets resolved to real files) |
| `ide-configs/` | Per-IDE MCP config snapshots (read-only copies; no secrets in these files) |
| `keychain-index.json` | List of keychain key names and their asset scopes, **without secret values** |
| `manifest.json` | Export metadata: timestamp, hub version, platform, list of included items |

**Security constraints:**
- Secret values are **never** written to the ZIP, only the keychain reference names.
- The export completes even if an IDE config snapshot fails — the failing IDE is noted in `manifest.json` with an error entry.
- ZIP filename format: `hub-backup-YYYYMMDD-HHMMSS.zip` written to the user's Downloads folder by default, with a file-picker override.

**Restore (V1 manual process):** The ZIP is documentation and a safety net. V1 does not ship a one-click restore wizard; users can manually re-import assets via **File → Import from URL** or drag-drop. A restore wizard is a V2 candidate.

**CLI equivalent:** `hub export --output ~/backups/`

This feature is the user-controlled safety net **before** V2 cloud sync lands. It also complements auto-update rollback — a ZIP taken before a major update can be restored manually if auto-rollback doesn't cover all changes.

### 14.6 Update Notification UI

Control Plane → Updates tab:
- **Pending**: modules with available updates (count badge on tab).
- **Apply all**: batch-apply pending updates with confirmation.
- **Module list**: per-module status, last updated, current version, available version.
- **History**: last N updates with timestamps, versions, and rollback buttons.
- Tray icon badge when updates are available.

---

## 15. Skills-Manager Migration

The onboarding wizard detects Skills-Manager.exe by checking:
- Windows: `%LOCALAPPDATA%/Programs/skills-manager/` or registry entries.
- macOS/Linux: `~/.skills-manager/` or equivalent paths.

If found, the migration wizard:

1. **Reads** Skills-Manager's asset database (attempts common schema patterns; falls back to directory scanning of known skill folders if schema is unreadable due to closed-source format).
2. **Presents** a list of detected skills and symlinks with checkboxes.
3. **Imports** selected skills into the hub registry: assigns manifest scaffolding, computes content hash, assigns `community` trust tier (since Skills-Manager items are unverified).
4. **Deconflicts**: any imported skill with the same ID as a seed asset goes through the conflict resolution flow (§6.3.2).
5. **Offers to disable** Skills-Manager's auto-sync for imported skills to prevent conflicts. Does not uninstall Skills-Manager.
6. All migration actions logged to `audit_log` with source `migration`.

If Skills-Manager's format cannot be parsed, the wizard falls back to a directory import: user specifies a folder, the hub scans for `SKILL.md` files, and imports all valid manifests.

---

## 16. Acceptance Criteria for V1

V1 is shippable when **all** of the following hold:

1. `hub` desktop app installs cleanly on Windows, macOS (Intel + Apple Silicon), and Linux (`.deb`, `.AppImage`, `.rpm`).
2. First-launch onboarding completes for a fresh user in under 90 seconds end-to-end.
3. 50 priority seed assets are searchable, sortable, and installable on at least one V1 adapter; smoke-tier install-path tests pass for all (asset, adapter, platform) triples in CI.
4. All 4 V1 IDE adapters detect and install in CI integration tests. (Antigravity adapter passes or ships as a stub with documented manual fallback.)
5. Composio OAuth flow completes end-to-end; token stored to keychain; subsequent runs reuse without re-auth.
6. Copy Skill workflow: clipboard output for each of the 4 V1 adapter formats is correctly formatted.
7. Import from Clipboard: a pasted skill with valid frontmatter imports, diffs against catalog version, and re-installs correctly.
8. Cross-IDE compatibility: a `SKILL.md` skill installs to VS Code Copilot and Codex with correct format adaptation and capability-mismatch warnings.
9. Conflict resolution: all three conflict types (MCP name, skill ID, install path) surface the correct dialog and execute each resolution option correctly.
10. Symlink-first: installs create symlinks by default; automatic fallback to copy is exercised and verified in CI.
11. Doctor produces structured diagnoses for 30+ built-in checks; auto-fix executes correctly for each fix it offers.
12. In-app documentation renders all `docs/` MDX; `Cmd/Ctrl+K` palette finds documents, assets, and commands.
13. Token optimizer: lossless strategy measurably reduces tokens on installed skills and prompt packs; aggressiveness slider shows "currently active strategies" correctly.
14. CLI supports `install`, `uninstall`, `list`, `doctor`, `mcp`, `evals`, `extensions`, `import`, `export` subcommands with `--json` output.
15. Audit log records all required event types; JSON export works.
16. App auto-update: update check, download, apply, and rollback all function end-to-end in a test environment.
17. Module updates: at least one asset module and the security scanner update on schedule; rollback restores previous version.
18. Skills-Manager migration wizard: detects a test Skills-Manager installation and imports skills correctly.
19. Telemetry stays local-only; no outbound upload in V1 binaries.
20. Light mode and dark mode both fully implemented; toggle in Settings; respect OS preference by default; all UI surfaces pass WCAG AA contrast in both modes.
21. **Install from URL/GitHub**: pasting a valid GitHub repo URL or HTTPS manifest URL clones, validates, registers, and optionally installs the asset end-to-end without error.
22. **"Installed Where" matrix view**: the matrix sub-screen in Control Plane shows the correct installed / broken / not-installed status for each (asset × IDE) cell, matching the `installations` table state.
23. **Export/Backup as ZIP**: the ZIP produced by Settings → Export contains all installed asset files, IDE config snapshots, the SQLite database, and the keychain reference index (no secret values); the ZIP is a valid archive that can be inspected without errors.
24. **Per-IDE Doctor health badges**: Catalog filter chips for IDE targets display the correct health badge (healthy / warning / error) matching the current Doctor state for that adapter.
25. **MCP config management**: `mcp_servers` table is populated correctly when MCP configs are written to IDE targets; Doctor MCP-config checks (JSON/TOML validity, missing required fields, binary path resolution) pass on a correctly configured system and fail with actionable messages on a deliberately broken one.
26. **`HubError` enum**: the exhaustive `HubError` enum (§4.4) compiles with `#[non_exhaustive]`; all anticipated V2 variant stubs are present; a match statement with a wildcard arm compiles without `unreachable_patterns` warnings.

---

## 17. Open Questions and Risks

### 17.1 Open Questions

- **Antigravity integration paths**: Antigravity's public integration API and config schema must be confirmed before adapter development begins. If documentation is unavailable, coordinate directly with the Antigravity team or ship the adapter as a stub.
- **Plugin SDK stability commitment**: Build 3+ internal extensions before publishing `0.1.0`. Write concrete graduation criteria in `docs/extensions/stability.md` before V1 ships.
- **Eval dataset curation**: V1 ships 20-skill × 5–10 fixtures starter bundle. Full 250+ asset coverage comes post-V1 via telemetry-driven crowdsourcing.
- **Compressive optimizer model choice**: V2 design spike required. Candidates: Phi-3-mini, Llama-3.2-1B via candle or mistral.rs, or remote API fallback. Do not begin V2 implementation without resolving runtime selection.
- **Extension dylib trust UX (V2)**: The friction between "allow this dylib to load" and "dismiss without thinking" must be carefully designed for V2. Proposal: require a separate one-time OS-level approval dialog distinct from the in-app flow.
- **Marketplace API rate limits**: Design caching and incremental update strategy before V1.1 ships the full 250-asset catalog. Cache marketplace responses; use ETags; schedule crawls off-peak.
- **Antigravity format spec**: If Antigravity uses a non-public workflow format, the compatibility layer in §7.4 will need reverse-engineered format mappings or direct vendor collaboration.

### 17.2 Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Antigravity adapter blocked by missing docs | Medium | Low (V1 ships stub) | Stub ships; full impl in V1.1 if unblocked |
| Plugin SDK design proves wrong | Medium | Medium | WASM-only reduces surface; internal-first strategy; `0.x` buys breakage latitude |
| Tauri 2 breaking changes during build | Low | Medium | Pin to specific Tauri 2 minor version; track upstream changelogs |
| Single-developer velocity | High | High | V1.1 exists as a pressure valve; 4 adapters instead of 10; auto-improvement deferred |
| Symlink permission issues on Windows | High | Low | Copy fallback is the mitigation; Doctor check identifies and auto-fixes |
| Skills-Manager format unreadable | Medium | Low | Fallback to directory scan; migration is a convenience, not a blocker |
| V1.1 features creeping back into V1 | Medium | High | §17.3 anti-scope-creep list is the hard line; each V1.1 feature has a §21.10 anchor — if the conversation starts with "what if we just add…", point here |

### 17.3 Explicit Non-Scope (Anti-Scope-Creep)

- **MCP process supervision and unified endpoint** (V2 — see §21.2): the McpHost supervisor, multiplexer, stdio transport, deadlock prevention, zombie cleanup, health monitoring, MCP-process Doctor checks, MCP-response token-optimizer interception. V1 manages MCP **configuration**; each IDE runs its own servers.
- **Local LLM Acceleration** — `LocalLlmProvider`, GGUF runtime, hardware detection, model downloads (V2 — see §21.3).
- Compressive token optimizer (V2, depends on Local LLM Acceleration — see §21.4).
- Auto-improvement loop — candidate generation, E2B sandboxing, diff approval (V2 — see §21.5).
- Native dylib extensions (V2 with explicit user consent — see §21.6).
- Cloud sync, team workspaces, hosted backend (V2 — see §21.7, §21.8).
- Cloud telemetry opt-in upload (V2 — see §21.9).
- **Structural token optimizer** (V1.1 — see §21.10.4).
- **Filesystem watcher for Skill Creator** (V1.1 — see §21.10.5).
- **Public Plugin SDK sample repos and crates.io publication** (V1.1 — see §21.10.6).
- **`webhook-template` asset kind** (V1.1 — see §21.10.7).
- **Eval harness execution** — V1 ships schema only; V1 catalog uses static seed scores. Running deferred to V2.
- Mobile clients (V3+ — see §21.11).
- Integrated AI chat interface for testing skills (out of scope — see §21.11).
- Replacing any IDE's own UI.
- Becoming a model gateway / API router.

---

## 18. Phased Roadmap

| Phase | Focus | Target Duration | Gating Criterion |
|---|---|---|---|
| **V1** | 4 adapters + MCP config management + catalog (50 assets) + Install-from-URL + matrix view + ZIP export + Doctor (with per-IDE health badges) + Skill Creator (Companion + Custom modes) + Copy/Import round-trip + lossless token optimizer + eval schema + auto-update + conflict resolution + migration + HubError enum | 10–13 weeks | All 26 V1 ACs pass; clean install on 3 platforms |
| **V1.1** | Remaining 6 adapters + full 250 asset catalog + structural token optimizer + filesystem watcher + public Plugin SDK + webhook-template kind + extended test matrix (see §21.10) | 6–8 weeks post-V1 | All V1.1 adapters pass CI; smoke + extended tiers pass |
| **V2** | MCP process supervisor + unified endpoint + Local LLM Acceleration + compressive optimizer + auto-improvement loop + eval harness execution + plugin SDK public release + dylib extensions + cloud sync + workspaces + telemetry upload (see §21 for full design detail per item) | Separate planning cycle | V1.1 stable for 30+ days; trigger conditions in §21.13 |
| **V3+** | Mobile, integrated AI chat (see §21.11) | TBD | V2 stable |

> **Long-term thinking is preserved in §21 V2+ Roadmap Detail.** Each deferred item there has rationale, design sketch, V1 marker locations, and acceptance criteria — so V2 planning starts with context, not a blank page.

---

## 19. Glossary

- **Adapter** — Rust impl of `IdeAdapter` for a specific IDE (Claude Code, Codex, etc.).
- **Asset** — anything cataloged: skill, MCP server, agent, prompt pack, IDE rule, script, policy pack, AGENTS.md, extension. (`webhook-template` is V1.1.)
- **Blob store** — content-addressed on-disk file store for large objects (eval logs, rollback snapshots). Files addressed by SHA-256; never stored in SQLite.
- **Composio** — managed OAuth platform for 250+ enterprise services. Used as single consent layer.
- **Doctor** — diagnostic engine and its CLI/UI surfaces.
- **E2B** — secure cloud microVM service for sandboxed code execution. (V2 only.)
- **Eval harness** — reusable benchmarking engine; pluggable per asset kind. V1: schema declared, no execution; V2: full harness runs power the auto-improvement loop.
- **Export/Backup as ZIP** — one-button Settings export of all installed assets, IDE config snapshots, the SQLite database, and the keychain reference index (no secret values) as a timestamped ZIP. See §14.5.
- **Hub** — this app.
- **`HubError`** — exhaustive Rust enum (`#[non_exhaustive]`) in `shared` crate declaring all known error variants including V2 stubs. See §4.4.
- **IDE target** — one of the AI dev tools the hub installs assets into. V1: Claude Code, Codex, Antigravity, VS Code Copilot.
- **Install from URL/GitHub** — flow for adding any manifest-compliant asset by pasting a Git repo or HTTPS manifest URL. See §6.8.
- **"Installed Where" matrix view** — Control Plane sub-screen showing assets × IDEs, each cell colored by installation status. See §12.1.
- **MCP** — Model Context Protocol; standard for connecting LLMs to tools.
- **`mcp_events`** — SQLite table declared in V1 (empty), populated in V2 when the MCP process supervisor lands. See §11.
- **`mcp_servers`** — SQLite table tracking per-IDE MCP server config entries written by the hub in V1. See §5.3 and §6.6.
- **McpHost** (V2) — Tokio-based supervisor managing MCP child processes and the unified endpoint. See §21.2.
- **Progressive Disclosure** — Anthropic's three-stage skill loading pattern (metadata → instructions → resources).
- **SKILL.md** — de facto manifest format for portable skills across Claude Code, VS Code/Copilot, Codex, and Gemini-compatible tools.
- **Symlink-first** — install strategy that creates OS symlinks into the hub's central asset store; falls back to file copy on error or platform limitation.
- **Token optimizer** — runtime subsystem reducing tokens at four chokepoints. V1: lossless strategy only. Structural lands in V1.1 (§21.10.4); compressive in V2 (§21.4).
- **Trust tier** — `verified` / `community` / `experimental` labels surfaced in Catalog UI.
- **Workspace** (V2) — shared registry scope; not present in V1, but every table column ready.

---

## 20. References

This spec synthesizes and revises the following sources:

1. *AI IDE Asset Hub: System Design and Strategy Report* — strategic foundation, 5-vulnerability security model.
2. *AI IDE Skills, Plugins, MCPs, APIs, Webhooks, Agents, and Tooling Research Report* — recommended 5-layer architecture, curated catalog.
3. *ai-ide-hub-plan.html* — design tokens, color system, typography, four-phase roadmap.
4. *Complete Skills Installation List for AI IDE Hub* — 250+ seed assets with per-IDE compatibility and install paths.
5. *Perplexity AI evaluation (2026-05-04)* — scope realism, schema bugs (secrets NULL, SQLite dialect framing), blob store gap, migration gap, SDK timing, install-path matrix sizing, update mechanism.
6. *Gemini 3.1 evaluation (2026-05-04)* — "boil the ocean" scope diagnosis, MCP multiplexer complexity, SQLite blob storage risk, dylib ABI instability, symlink vs. copy ambiguity.
7. *Author scope decisions (2026-05-04)* — V1 adapter set (Claude Code, Codex, Antigravity, VS Code Copilot); auto-improvement deferred to V2; Copy Skill + Import from Clipboard workflow; Skill Creator v2 watch-and-sync; WASM-only extensions; symlink-first with copy fallback; full conflict resolution; auto-update with rollback; lightweight MCP event logging.

User's explicit V1 inclusion list: Composio, Firecrawl, Playwright, E2B, GitHub, Figma MCPs; obra/superpowers, frontend-design, test-driven-development, find-docs skills; Cursor, Windsurf, Cline, RooCode IDE targets (V1.1); ai-ready, awesome-cursorrules, antigravity-workflows, codex-plugin-scanner integrations.

---

## 21. V2+ Roadmap Detail

> This section preserves design thinking for capabilities deliberately deferred from V1. It is not implementation guidance; it is *intent preservation*. Each entry documents why it was deferred, what the architecture should look like when it lands, where in the V1 codebase markers point to, and what the acceptance criteria look like.
>
> **The point:** when V2 planning begins, this section is the starting document. Nothing has to be re-derived from scratch. Six months of context is preserved.

### 21.1 Marker Comment Convention

When V1 code reaches an architectural seam where a V2 capability will land, the build plan inserts a marker:

```rust
// V2: <one-line summary>
// See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.<n>
```

For TypeScript/React frontend:

```ts
// V2: <one-line summary>
// See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.<n>
```

For configuration files (`Cargo.toml`, `tauri.conf.json`):

```toml
# V2: <one-line summary>
# See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.<n>
```

**Rules:**
1. Markers are written by the build plan during the writing-plans phase, not added ad hoc later.
2. Every marker references a specific subsection of §21.
3. When V2 work begins on an item, the V2 implementation **removes** the marker and replaces it with the actual code.
4. CI includes a `lints/v2-markers.rs` check that ensures every `// V2:` marker references a valid §21 anchor and that anchors with no markers anywhere in the codebase get flagged for review (orphan detection).
5. The Build-Time Inventory table in §21.11 is regenerated by a tool (`hub-tools list-v2-markers`) that scans the repo for `// V2:` lines.

---

### 21.2 MCP Process Supervisor and Unified Endpoint

**Status:** Deferred from V1. V1 ships **MCP configuration management only** (§6.6) — read/write IDE configs, inject credentials, verify binaries. V2 adds the actual host that spawns and supervises MCP servers and exposes a single unified endpoint that all IDEs can point at.

**Rationale for deferral:**
- Highest-complexity V1 subsystem per Gemini 3.1 evaluation: stdio↔HTTP/SSE translation, deadlock prevention, zombie cleanup, port management, namespace conflict resolution. "Notoriously difficult to build robustly."
- V1 config-management half delivers the user-facing pain relief on its own ("don't configure MCPs in 4 places"). Process supervision is a strict upgrade, not a fix for something broken.
- Forward-compatible types in V1 (`McpTransport::Stdio` with `Http`/`Sse` stubbed; `McpServerEntry` with keychain refs not resolved values) mean V2 lands as a strict addition, not a breaking change.

**Topology (V2):**

```
┌─────────────────────────────────────────────────────────────┐
│  McpHost  (Tokio async supervisor)                          │
│                                                             │
│  HTTP/SSE server at localhost:[PORT]/mcp                    │
│  (default 7474, configurable, port-fallback list)           │
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │ ServerState  │  │ ServerState  │  │  ServerState     │  │
│  │ github       │  │ firecrawl    │  │  composio        │  │
│  │ stdio child  │  │ stdio child  │  │  stdio child     │  │
│  │ request queue│  │ request queue│  │  request queue   │  │
│  └──────────────┘  └──────────────┘  └──────────────────┘  │
└─────────────────────────────────────────────────────────────┘
        ▲                ▲                  ▲
        │                │                  │
   IDE Client A      IDE Client B      IDE Client C
  (Claude Code)      (Codex)          (VS Code Copilot)
```

Each MCP server has exactly one `ServerState` instance managing its child process, request queue, and health state. IDE clients connect to the HTTP/SSE endpoint; `McpHost` routes requests by tool namespace and multiplexes responses back.

**Tool namespacing (V2):**

All registered MCP tools are namespaced by server ID: `github/create_issue`, `firecrawl/scrape`, etc. On incoming tool call:

1. Parse `tool_name` field; split on first `/` → `(server_id, local_tool_name)`.
2. Enqueue request on `server_id`'s request queue.
3. Strip namespace prefix; forward `local_tool_name` to the child process.
4. Attach original `session_id + request_id`; await response.
5. Return to originating IDE client.

If no namespace separator is present, attempt disambiguation by scanning registered tool names. If ambiguous, return a structured error listing the conflicting server IDs.

**Process lifecycle (V2):**

```rust
pub struct ServerState {
    pub id: String,
    pub status: Arc<RwLock<ServerStatus>>,     // alive | restarting | failed | disabled
    pub child: Arc<Mutex<Option<Child>>>,
    pub request_tx: mpsc::Sender<McpRequest>,
    pub health: Arc<AtomicU8>,
    pub restart_count: Arc<AtomicU32>,
    pub last_crash: Arc<Mutex<Option<Instant>>>,
}
```

Spawn sequence: resolve binary, inject only declared env vars (read keychain at spawn time), set working directory to asset directory, spawn with all stdio piped, launch independent Tokio tasks (`stdin_writer`, `stdout_reader`, `stderr_logger`), register in `McpHost.servers`.

Shutdown sequence: send MCP `shutdown` notification → close stdin → wait 3s → SIGTERM → wait 1s → SIGKILL → `waitpid` for zombie reap. On hub crash: scan for orphaned PIDs from previous session at next startup; kill survivors.

**Deadlock prevention (V2):**

Primary risk: child stops reading stdin while hub blocks writing; child's stdout fills because nobody's reading.

Mitigations:
- `stdin_writer` and `stdout_reader` run as independent Tokio tasks with no shared locks.
- `stdin_writer` uses `tokio::time::timeout(5s)` on every write. On timeout: log to Doctor, mark server `restarting`, trigger restart.
- `stdout_reader` uses bounded 1MB internal buffer. If buffer fills without consumption: log warning, discard oldest, emit `context_overflow` event to Doctor.
- Never hold a mutex while awaiting a read or write.

**Health monitoring (V2):**

Every 30 seconds for each `alive` server: send MCP ping; if no pong within 5s, mark `unresponsive`, increment restart count, schedule restart with exponential backoff (1s, 2s, 4s, 8s, 16s up to 5 attempts). After 5 failures: mark `failed`, emit Doctor error, surface to system tray. `restart_count` resets if server stays alive >60s after restart.

**Port management (V2):**

Try `localhost:7474`, fallback to 7475-7478, surface error if all taken. Write chosen port to `config.toml` under `mcp_port`. Control Plane → MCP tab displays current port with copy button. Doctor verifies endpoint responds to OPTIONS within 2s.

**Large response handling (V2):**

Responses passing through McpHost checked against 50KB threshold:
- ≤ 50KB: forward as-is.
- \> 50KB and structural optimizer enabled: run through optimizer (the primary use case for the structural strategy that V1.1 ships).
- \> 50KB and optimizer disabled: truncate at 50KB with truncation marker.
- Binary/base64 data: extract to blob store; replace with `hub://blobs/<sha256>` reference.

**Session management (V2):**

Each IDE client connection gets a UUID session ID at first connect (memory only). Sessions appear in `mcp_events` log for debugging correlation. Sessions stateless by default; server-sent subscriptions carry session ID.

**Authentication (V2):**

No auth required for `localhost` connections by default. Optional: random bearer token at startup, memory only, enable via Settings → MCP → Require local auth token.

**Error propagation (V2):**

```rust
pub struct HubMcpError {
    pub server_id: String,
    pub tool_name: String,
    pub error_code: McpErrorCode,
    pub human_message: String,
    pub raw_error: Option<String>,
    pub doctor_check_id: Option<String>,
}
```

Errors returned to IDE as valid MCP error responses with `human_message` in `message` and `doctor_check_id` in `data`. IDE displays "Check Hub Doctor for details."

**MCP event log activation (V2):**

The `mcp_events` table (declared but unused in V1) becomes populated when V2 supervisor lands. Schema is V1; rows start landing in V2.

**V1 marker locations (added during writing-plans phase):**

- `src-tauri/crates/runtime/mod.rs` — module exports include `// V2: pub mod mcp;` stub.
- `src-tauri/crates/runtime/src/lib.rs` — `RuntimeContext` struct includes `// V2: pub mcp_host: Option<Arc<McpHost>>` field.
- `src-tauri/crates/shared/src/error.rs` — `HubError::Mcp(HubMcpError)` variant declared `#[non_exhaustive]` per §4.4.
- `src-tauri/crates/adapters/src/lib.rs` — `McpTransport::Http` and `McpTransport::Sse` variants commented with `// V2:`.
- `src/routes/control-plane/Mcp.tsx` — V1 shows configuration view; V2 adds runtime tab.

**Acceptance criteria (V2):**

- McpHost spawns and supervises Composio, Firecrawl, Playwright, E2B, GitHub, Figma simultaneously.
- Unified endpoint at `localhost:[PORT]/mcp` responds correctly to MCP protocol.
- Survives: server crash + auto-restart, concurrent requests from two IDE clients, deliberately deadlocked server (detected and restarted within 10 seconds), port conflict (fallback to next port).
- Doctor reports correct health status for all MCP runtime checks after each failure scenario.
- Token optimizer's MCP-response chokepoint becomes active (intercepts and applies structural strategy when enabled).

**Dependencies:**

- §21.5 (Local LLM Acceleration) is independent — supervisor doesn't need an LLM.
- §21.4 (Compressive optimizer) gains MCP-response chokepoint when this lands.

---

### 21.3 Local LLM Acceleration

**Status:** Deferred from V1. Architecturally absent (no trait, no SDK extension hook, no UI). V1 ships pure deterministic logic everywhere this would integrate.

**Rationale for deferral:**
- Adds 3-4 weeks to V1 timeline (model storage, GGUF runtime via `llama-cpp-2`, hardware detection across CUDA/Metal/ROCm, model download UX, license terms management).
- Distribution complexity: 2-10GB model downloads, GPU driver troubleshooting, per-platform acceleration backends.
- Subsystems that *could* benefit (Doctor, conflict resolution, IDE adaptation) work cleanly without an LLM via deterministic templates and structural translation.
- The only V1 feature that *strictly needs* a local LLM (compressive token optimizer) contributes diminishing returns over the structural strategy already in V1.

**Design sketch (V2):**

```rust
// crates/runtime/src/llm/provider.rs

pub trait LocalLlmProvider: Send + Sync {
    fn id(&self) -> &str;
    fn capabilities(&self) -> LlmCapabilities;
    async fn generate(&self, prompt: &str, opts: GenOpts) -> Result<String, LlmError>;
    async fn embed(&self, text: &str) -> Result<Vec<f32>, LlmError>;
    async fn score_compression(&self, text: &str) -> Result<Vec<TokenScore>, LlmError>;
    async fn tokenize(&self, text: &str) -> Result<Vec<u32>, LlmError>;
    fn health(&self) -> ProviderHealth;
}

pub struct LlmCapabilities {
    pub supports_generate: bool,
    pub supports_embed: bool,
    pub supports_compression_scoring: bool,
    pub max_context: usize,
    pub estimated_tps: u32,            // tokens per second
    pub hardware: HardwareTier,        // CpuOnly | Metal | Cuda | Rocm | Remote
}
```

**Reference providers (V2 ships at least one first-party):**

| Provider | Backend | Format | Hardware |
|---|---|---|---|
| `llama-cpp` (first-party) | `llama-cpp-2` crate | GGUF | CPU / Metal / CUDA / ROCm |
| `ollama` (first-party adapter) | HTTP to local Ollama daemon | Ollama format | Whatever Ollama supports |
| `lm-studio` (community) | LM Studio's OpenAI-compatible local server | Various | Whatever LM Studio supports |
| `remote-api` (fallback) | OpenAI-compatible REST | N/A | Network |

**Recommended bundled models (V2):**

| Purpose | Model | Quantization | Disk size | License |
|---|---|---|---|---|
| Embeddings (catalog search, RAG) | `nomic-embed-text-v1.5` | F16 GGUF | 140 MB | Apache 2.0 |
| Compression scoring (LLMLingua-2) | `llmlingua-2-bert-multilingual` | INT8 ONNX | 110 MB | MIT |
| General LLM (Doctor, adaptation) | `Phi-3.5-mini-instruct` | Q4_K_M GGUF | 2.4 GB | MIT |

**Model storage (V2):**

```
%LOCALAPPDATA%/ai-ide-hub/models/
├── nomic-embed-text-v1.5/
│   ├── model.gguf
│   └── manifest.toml         (license, hash, version, source URL)
├── phi-3.5-mini-instruct/
│   ├── model.gguf
│   └── manifest.toml
└── llmlingua-2/
    ├── model.onnx
    └── manifest.toml
```

Models live **outside** the SQLite database and outside the blob store. SQLite stores only references in a new `llm_models` table (V2 migration).

**Hardware detection (V2):**

```rust
pub fn detect_hardware() -> HardwareReport {
    HardwareReport {
        cpu_arch: target_arch(),                    // x86_64 / aarch64
        cpu_cores: num_cpus(),
        ram_gb: total_memory_gb(),
        gpus: detect_gpus(),                        // Vec<GpuInfo>
        recommended_tier: recommend_tier(...),      // CpuOnly | Metal | Cuda | Rocm
    }
}
```

GPU detection: NVIDIA via `nvidia-smi` and `CUDA_VISIBLE_DEVICES`; AMD via `rocminfo`; Apple Silicon via `arch == aarch64 && os == macos`. Surface results in onboarding so users see what acceleration is available before committing to a model download.

**Subsystem integration points (where V1 markers will sit):**

| V1 location | V2 enhancement |
|---|---|
| `crates/governance/doctor.rs` — `Diagnosis::detail` template strings | LLM-generated dynamic remediation messages with context from recent `mcp_events` |
| `crates/adapters/{any}.rs` — `adapt_asset()` structural translation | LLM-assisted format adaptation with capability-loss summarization |
| `crates/registry/conflict.rs` — `detect_conflicts()` name/hash matching | LLM-assisted semantic similarity (detects functionally identical skills under different names) |
| `crates/runtime/optimizer/structural.rs` | LLMLingua-2 compressive strategy unlocked when provider present |
| `src/routes/catalog/SearchInput.tsx` — full-text search | Vector embedding search via `provider.embed()` + cosine similarity |
| `crates/runtime/skill_creator.rs` (new in V2) — offline authoring | Local LLM as Skill Creator v2 alternative when Claude API unavailable |

**Onboarding flow (V2):**

1. After IDE detection: "Optional: Enable Local LLM Acceleration?"
2. Show hardware detection report.
3. If user opts in: present model selection (recommended defaults based on hardware tier).
4. Model download with progress, resumable, hash-verified.
5. First-run smoke test: `provider.generate("Hello") -> "Hi" or similar`.
6. Surface in `Doctor` if anything fails.

**Acceptance criteria (V2):**

- A single `LocalLlmProvider` extension can be installed via the SDK and registered.
- Catalog search transparently switches between full-text (no provider) and semantic (provider present).
- Compressive token optimizer becomes available immediately when a provider with `supports_compression_scoring: true` is loaded.
- Doctor remediation messages generate with provider; fall back to templates without.
- Hardware detection runs without crashing on any of: x86_64 with no GPU, x86_64 with NVIDIA, x86_64 with AMD, aarch64 macOS, aarch64 Linux.
- Model downloads are resumable, hash-verified, and respect cancellation.
- Disabling the provider in Settings → Features cleanly unloads the model and frees memory.

**V1 marker locations (added during writing-plans phase):**

- `crates/governance/doctor.rs` — every `Diagnosis::new(...)` site that returns a remediation template.
- `crates/adapters/claude_code.rs` and 3 sibling files — `adapt_asset()` body.
- `crates/registry/conflict.rs` — `detect_skill_id_collision()` body.
- `crates/runtime/optimizer/mod.rs` — registration of strategies (compressive variant).
- `src/routes/catalog/SearchInput.tsx` — search input handler.

---

### 21.4 Compressive Token Optimizer

**Status:** Stubbed in V1 (strategy registered but returns "requires LLM provider" error). Becomes functional when §21.2 lands.

**Rationale for deferral:** Strict dependency on §21.2.

**Design sketch (V2):**

The compressive strategy uses the LLMLingua-2 algorithm:
1. Tokenize input with the host model's tokenizer (via `provider.tokenize()`).
2. Score each token's importance using a small encoder model (via `provider.score_compression()`).
3. Greedy-keep tokens above a threshold determined by aggressiveness.
4. Reassemble preserved tokens; verify output validity.

**Integration:**

```rust
// crates/runtime/optimizer/compressive.rs

pub struct CompressiveStrategy<'a> {
    provider: &'a dyn LocalLlmProvider,
    aggressiveness: f32,       // 0.0 - 1.0
}

impl OptimizationStrategy for CompressiveStrategy<'_> {
    async fn optimize(&self, input: &str) -> Result<OptimizedOutput, OptimizerError> {
        if !self.provider.capabilities().supports_compression_scoring {
            return Err(OptimizerError::ProviderLacksCompression);
        }
        // ... LLMLingua-2 algorithm
    }
}
```

**V1 marker:** `crates/runtime/optimizer/mod.rs`

**Acceptance criteria (V2):**

- Compressive strategy reduces input tokens by 50-80% on representative MCP tool responses.
- Eval delta against benchmark dataset shows < 10% accuracy regression at 60% aggressiveness; warns if regression exceeds threshold.
- Per-asset `optimizer_max_level: compressive` cap enforced.

---

### 21.5 Auto-Improvement Loop

**Status:** Deferred. Eval harness ships in V1 (benchmarking-only); candidate generation, sandboxing, and approval gating are V2.

**Rationale for deferral:** "SaaS startup unto itself" (Gemini review). Building the full pipeline (candidate generation via Skill Creator v2, E2B microVM sandbox, regression evals, diff approval UX) within V1 conflicts with the V1 timeline. Has hard dependencies on §21.2 (LLM provider) for candidate generation quality scoring.

**Design sketch (V2):**

```
Trigger (cron / on-demand / Doctor regression alert)
        │
        ▼
Candidate Generation (Skill Creator v2 + LocalLlmProvider)
        │
        ▼
Eval Run (each candidate × asset's dataset + regression dataset)
        │
        ▼
Reject candidates that regress on ANY metric
        │
        ▼
Sandbox Trial (E2B microVM, 60s timeout, no network)
        │
        ▼
Diff View → Human Approval → Promote → New Version Row
        │                  └→ Reject → Discard
        ▼
Audit Log
```

**Subsystems involved:**

- New crate: `crates/runtime/improver/`
- E2B integration via `e2b-rs` (when published) or HTTP client to E2B API
- Diff view UI under Control Plane → Improver tab
- New tables: `improvement_candidates`, `sandbox_runs`

**Dependencies:** §21.2 (provider for candidate scoring), `e2b-rs` crate or stable E2B HTTP API.

**V1 marker locations:**

- `crates/runtime/evals/mod.rs` — eval result type already includes a `regression_signal` field nullable in V1.
- `src/routes/control-plane/Improver.tsx` — placeholder route currently shows "V2 capability".

**Acceptance criteria (V2):**

- Auto-improvement runs end-to-end on at least one asset: trigger → candidate → eval → sandbox → human-approval → version bump.
- All steps log to `audit_log` with before/after.
- Promoted candidates can be rolled back via §14 update system.
- Failed sandbox runs do not affect production assets.

---

### 21.6 Native Dylib Extensions

**Status:** Deferred. V1 supports WASM extensions only.

**Rationale for deferral:** Cross-platform ABI instability, segfault risk, sandbox break risk. WASM (via `wasmtime`) provides safety guarantees that dylibs do not.

**Design sketch (V2):**

- Dylib extensions go through a separate explicit OS-level approval dialog (not just an in-app modal). On macOS this is a Gatekeeper-style prompt; on Windows, a UAC-style elevation; on Linux, a polkit prompt or equivalent.
- Dylib symbols are loaded via `libloading` against a strictly-typed C ABI defined in `ai-ide-hub-sdk-cabi`.
- Dylibs run in the same process as the hub (no sandbox); compromise = full hub compromise. This is why the approval friction has to be high.

**V1 marker:** `crates/sdk/src/lib.rs` — extension loader currently only supports `Wasm` variant.

**Acceptance criteria (V2):**

- Dylib loading requires OS-level elevation prompt, distinct from in-app dialogs.
- Loader verifies signature (Apple-signed on macOS, Authenticode on Windows, sigstore on Linux) before loading.
- Failed dylib loads do not crash the hub.
- Dylib unloading is supported (returns memory cleanly).
- Documentation in `docs/extensions/dylib-safety.mdx` covers risks comprehensively.

---

### 21.7 Cloud Sync Across Machines

**Status:** Deferred. V1 is single-user / single-machine.

**Rationale for deferral:** Adds backend infrastructure (storage, conflict resolution at sync time, end-to-end encryption design, account management). Out of personal-first scope.

**Design sketch (V2):**

- **Storage backend:** user-pluggable. First-party support for: GitHub Gist (encrypted), iCloud Drive, Dropbox, S3-compatible buckets. Sync is just file-level diff against a remote `manifest.toml` listing all assets and their content hashes.
- **End-to-end encryption:** age-encrypted blobs; key derived from user passphrase or stored in OS keychain.
- **Conflict resolution at sync time:** existing §6.3 conflict resolution applies; sync just exposes conflicts that originated on the other machine.
- **Selective sync:** per-asset `sync: bool` flag in manifest. Secrets never sync (always machine-local).

**V1 readiness:** `workspace_id` columns in schema (already in V1) provide the multi-tenant data path; sync is just one more `workspace_id`-scoped writer.

**V1 marker locations:**

- `crates/registry/migrations/V1__init.sql` — `workspace_id` columns are already V1, no marker needed.
- `crates/governance/sync.rs` — file does not exist in V1; create as `// V2:` stub.

**Acceptance criteria (V2):**

- Two machines sharing a sync backend converge to identical asset state within 60 seconds of a change on either side.
- Conflicts surface to the user; never silent overwrite.
- Secrets never appear in synced data.
- End-to-end encryption verified via test vectors.

---

### 21.8 Team Workspaces & Private Registries

**Status:** Deferred. V1 is single-user.

**Rationale for deferral:** Requires user accounts, role-based access, organization billing model, hosted backend. Out of personal-first scope; conflicts with OSS-friendly pricing.

**Design sketch (V2):**

- Workspaces are `workspace_id` scopes already plumbed through V1 schema.
- Team workspace = a workspace that multiple `actor`s can write to; uses signed events with actor identity.
- Private registries are marketplace sources scoped to a workspace; configured by a workspace admin.
- Permissions: `read`, `install`, `publish`, `admin` per workspace.

**V1 readiness:** `workspace_id` everywhere; `actor` column on `audit_log`. Both already in V1.

**V1 marker locations:**

- `crates/registry/marketplace.rs` — currently treats all sources as public; add `// V2:` marker on the source-resolution function.
- `src/routes/settings/Workspaces.tsx` — file does not exist in V1; create as `// V2:` stub when V2 begins.

**Acceptance criteria (V2):**

- Workspace creation, role assignment, and revocation work end-to-end.
- Private registry visible only to authorized members.
- Audit log entries include actor identity for every workspace operation.

---

### 21.9 Cloud Telemetry Opt-in Upload

**Status:** Deferred. V1 telemetry is local-only.

**Rationale for deferral:** Hosted aggregation backend, anonymization pipeline, opt-in UX, privacy review.

**Design sketch (V2):**

- Daily batch upload of opted-in events: `install`, `uninstall`, `eval_run`, `optimization_applied`, `doctor_check_failed` (no payloads, no identifying info).
- Aggregated data drives community-wide popularity scoring (replaces V1's manual popularity sourcing).
- Opt-in is a single toggle in Settings; defaults OFF; explanation page describes exactly what is and isn't sent.

**V1 marker:** `crates/governance/telemetry.rs` — `upload_batched_events()` is a stub in V1 returning `Ok(0)` always.

**Acceptance criteria (V2):**

- Toggle works; OFF means zero outbound network traffic for telemetry endpoints.
- Aggregation backend produces public popularity dashboard.
- Privacy notice explicitly enumerates fields uploaded.

---

### 21.10 V1.1 Items

These are *not* V2; they are the V1.1 follow-on milestone (~6-8 weeks post-V1).

#### 21.10.1 Six Additional IDE Adapters

`Cursor`, `Windsurf`, `Cline`, `RooCode`, `ClaudeDesktop`, `MSCopilot`.

**V1 marker:** `crates/adapters/src/lib.rs` — adapter registration list with WASM extensions documented.

#### 21.10.2 Full 250-Asset Catalog

V1 ships 50 priority assets; V1.1 ships the rest.

**V1 marker:** `assets/seed/manifest.toml` — list of 50 V1 entries with V1.1 entries commented out.

#### 21.10.3 Full Install-Path Test Matrix

V1 runs smoke tier in CI; V1.1 enables extended tier on every PR and full tier nightly.

**V1 marker:** `.github/workflows/test.yml` — extended tier currently runs nightly-only.

#### 21.10.4 Structural Token Optimizer

Section pruning by relevance scoring, pagination, Progressive Disclosure for skills. Targets the skill-load and prompt-pack chokepoints in V1.1; the MCP-response chokepoint becomes available when V2 supervisor (§21.2) lands.

**V1 marker:** `src-tauri/crates/runtime/optimizer/mod.rs` — strategy registry has `// V1.1: Structural` placeholder.

**Acceptance criteria (V1.1):**
- Structural strategy reduces tokens 30-60% on representative skill loads.
- Per-asset `optimizer_max_level: structural` cap enforced.
- Eval delta against benchmarks shows < 5% accuracy regression at default aggressiveness.

#### 21.10.5 Filesystem Watcher for Skill Creator v2

Cross-platform debounced filesystem watcher on Claude Code's skills directory (and OS equivalents) that auto-detects skills authored via Skill Creator v2 in Claude Code, validates them, and offers cross-IDE installation. Replaces the V1 manual Copy/Import round trip.

**Why deferred from V1:** cross-platform filesystem event handling has fiddly edge cases (debouncing, permission handling, symlink traversal, atomic-write detection). The manual Copy Skill + Import from Clipboard workflow in §7.2 achieves the same outcome with zero background complexity — well-suited for V1's "validate the loop first" stance.

**V1 marker:** `src-tauri/crates/runtime/skill_creator.rs` — `// V1.1: Filesystem watcher` placeholder.

**Acceptance criteria (V1.1):**
- Watcher detects new and modified skill files within 2 seconds across all V1.1 IDE targets.
- Debouncing prevents duplicate import events for the same change.
- Symlink traversal does not infinite-loop.
- All changes log to `audit_log` with source `watcher`.

#### 21.10.6 Public Plugin SDK Sample Repos

V1 develops the SDK internally and uses it to author the hub's own first three production extensions before any public exposure. V1.1 publishes:

- `ai-ide-hub-sdk` to `crates.io` at `0.1.0` with experimental labeling.
- Five sample extension repos under `extensions-samples/<name>/`, one per extension point (`adapter`, `marketplace-source`, `asset-kind`, `eval-harness`, `runtime`).
- Full extension authoring docs in `docs/extensions/`.
- Stability commitment language in `docs/extensions/stability.md`.

**Why deferred from V1:** The user explicitly chose internal-first to avoid publishing an API that breaks community extensions before the design is validated. Publishing before stability removes ~1-2 weeks of documentation polish and sample-maintenance cost from V1's critical path.

**V1 marker:** `src-tauri/crates/sdk/Cargo.toml` — `publish = false` with `# V1.1: change to true after 3 internal extensions ship`.

#### 21.10.7 `webhook-template` Asset Kind

n8n templates, Codex automations, custom webhook recipes. Adds Workbench editor templates and per-target adaptation logic. V1's nine asset kinds (skill / mcp-server / prompt-pack / ide-rule / agent / script / policy-pack / agents-md / extension) cover daily-use cases; webhooks are legitimate but lower-urgency.

**V1 marker:** `src-tauri/crates/shared/src/asset.rs` — `AssetKind::WebhookTemplate` declared but registered handlers return `Err(NotSupportedV1)`.

---

### 21.11 V3+ Items (Notes Only)

Listed for completeness; no V1 markers needed.

- **Mobile clients (iOS/Android):** Tauri 2 supports mobile targets, but the value proposition for mobile is unclear (developers don't manage AI assets on phones). Reconsider only if a clear use case emerges.
- **Integrated AI chat for testing skills:** Skills-Manager's roadmap, not ours. Out of scope for our hub.

---

### 21.12 Build-Time Inventory (regenerated by tooling)

This table is auto-generated by `hub-tools list-v2-markers` (a tool created during V1 build). It scans all V1 source files for `// V2:` lines and reports them with file:line:section.

```
[empty in spec; populated automatically once V1 code exists]

Example expected entries:
  src-tauri/crates/governance/doctor.rs:42  // V2: LLM-generated remediation. See §21.2
  src-tauri/crates/adapters/codex.rs:87     // V2: Format adaptation via LLM. See §21.2
  src-tauri/crates/registry/conflict.rs:128 // V2: Semantic skill matching. See §21.2
  src-tauri/crates/runtime/optimizer/mod.rs:55 // V2: Compressive strategy. See §21.3
```

The CI lint `lints/v2-markers.rs` runs this tool and:
1. Verifies every marker references a valid `§21.<n>` anchor.
2. Flags `§21.<n>` anchors that have no markers anywhere (orphans for review).
3. Outputs the table in `docs/superpowers/specs/v2-marker-inventory.md` (auto-generated, gitignored if regenerated frequently).

---

### 21.13 V2 Planning Trigger

V2 planning begins when **any** of the following hold:

1. V1 ships and remains stable in production for 30 consecutive days.
2. V1.1 ships completing the 10-IDE adapter matrix.
3. A community contributor lands a `LocalLlmProvider` extension via the SDK, demonstrating that §21.2 can be unblocked externally.
4. User-driven priority shift makes a specific V2 item the most valuable next investment.

When V2 planning begins, the first action is: re-read §21 in full, validate that each item's design sketch still matches current ecosystem reality, and decompose the highest-priority items into a V2 spec following the same brainstorming → spec → plan flow as V1.
