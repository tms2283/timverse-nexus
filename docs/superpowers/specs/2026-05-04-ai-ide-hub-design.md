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

V1 ships: 50 priority seed assets (full 250+ in V1.1), all 4 V1 IDE adapters, MCP runtime with a unified `localhost:7474/mcp` endpoint, Composio OAuth integration, Skill Creator v2 with cross-IDE compatibility layer, manual skill editing with Copy Skill workflow, in-app documentation, Doctor diagnostics with 30+ checks and extensive MCP auto-fixes, plugin SDK (WASM only), configurable token optimizer (lossless + structural), automatic app and module updates with rollback, and a CLI sibling (`hub` binary). The auto-improvement loop and compressive optimizer are V2.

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
- **Adapters for 4 IDE targets**: Claude Code, Codex, Antigravity, VS Code with Copilot.
- **MCP runtime**: spawn, supervise, and restart MCP server processes; expose unified `localhost:7474/mcp` endpoint. Extensive robustness: deadlock prevention, zombie cleanup, port management, health monitoring, auto-restart with backoff. (See §6.6 for full pre-build design.)
- **Composio integration**: OAuth across 250+ enterprise platforms.
- **Skill Creator v2**: Claude-native skill execution + cross-IDE compatibility layer.
- **Manual skill editing**: Monaco editor in Workbench with frontmatter validator.
- **Copy Skill workflow**: one-click clipboard copy of any skill for paste-into-IDE AI improvement.
- **Doctor diagnostics**: 30+ built-in checks across IDE, MCP, Secrets, Filesystem, Network categories. Auto-fix where safe. Particularly deep MCP health coverage.
- **Token optimizer**: lossless and structural strategies. Compressive strategy deferred to V2.
- **In-app documentation**: MDX bundled in binary, command-palette searchable, deep-linked from Doctor.
- **Plugin SDK**: five extension points, WASM format only (dylib deferred to V2), signed manifests, sample extensions.
- **CLI sibling** (`hub` binary): `install`, `uninstall`, `list`, `doctor`, `mcp`, `evals`, `extensions` subcommands with `--json` output.
- **Audit log + telemetry**: local, opt-in upload only in V2+.
- **MCP event logging**: lightweight metadata only (not payload blobs). See §11.
- **Auto-update system**: Tauri updater for the app binary; per-module update scheduling for assets, skills, MCP configs, and documentation. Rollback on failed update.
- **Conflict resolution**: explicit collision handling for MCP server names, skill IDs, and install paths.
- **Skills-Manager migration wizard**: detect existing Skills-Manager installation and import state.
- **Eval harnesses** (benchmarking only; auto-improvement loop is V2).

### 3.3 In Scope for V1.1 (follow-on milestone, ~6–8 weeks post-V1)

- Remaining 6 IDE adapters: Cursor, Windsurf, Cline, RooCode, Claude Desktop, MS Copilot.
- Full 250+ seed assets with complete install-path test coverage.
- Expanded Skill Creator cross-IDE compatibility (additional target formats).
- Full install-path test matrix across all adapters × all platforms.

### 3.4 Out of Scope for V1/V1.1

- Cloud sync across machines (V2).
- Team workspaces and private registries (V2).
- Auto-improvement loop — candidate generation, E2B sandboxing, diff approval (V2).
- Hosted backend, billing, accounts (deferred indefinitely; OSS bias).
- Mobile clients (V3 if at all).
- Native dylib extensions (V2 with explicit user consent model).
- Compressive token optimizer / LLMLingua-2-style compression (V2).
- Integrated AI chat interface for testing skills (Skills-Manager's roadmap, not ours).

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
│  Runtime         MCP host · process supervisor · sandboxing      │
│  layer           Eval harnesses (bench only) · Token optimizer   │
│                  Webhook execution · local HTTP API              │
├──────────────────────────────────────────────────────────────────┤
│  Adapter         Per-IDE install logic · path resolution         │
│  layer           Symlink manager · format translation            │
│                  Conflict resolution · copy fallback             │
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

---

## 5. Canonical Asset Model

### 5.1 Asset Kinds

| Kind | Description | V1 examples |
|---|---|---|
| `skill` | Reusable agent capability with `SKILL.md` | code-reviewer, frontend-design, test-driven-development |
| `mcp-server` | Model Context Protocol server | firecrawl, playwright, github, e2b, composio, figma |
| `prompt-pack` | Slash-commands, prompt templates | superpowers slash-commands, antigravity-workflows |
| `ide-rule` | IDE-specific rule file | `.cursorrules` templates from awesome-cursorrules |
| `agent` | Agent template (LangGraph, CrewAI, AutoGen) | reviewer-crew, research-graph |
| `webhook-template` | Automation flows | n8n templates, Codex automations |
| `script` | Helper scripts | post-install hooks, env doctors |
| `policy-pack` | Security/governance bundles | trail-of-bits-security, codex-plugin-scanner config |
| `agents-md` | Repo-wide instruction documents | AGENTS.md, CLAUDE.md, copilot-instructions templates |
| `extension` | Hub plugin (WASM only in V1) | community adapters, custom marketplace sources |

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

-- Lightweight MCP event log — metadata only, no payload blobs.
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
    fn install(&self, asset: &Asset, strategy: InstallStrategy) -> Result<InstallReport, AdapterError>;
    fn uninstall(&self, asset_id: &str) -> Result<(), AdapterError>;
    fn list_installed(&self) -> Vec<InstalledRef>;
    fn supported_kinds(&self) -> &[AssetKind];
    fn install_path(&self, kind: AssetKind) -> PathBuf;
    fn supports_symlinks(&self) -> bool;
    fn adapt_asset(&self, asset: &Asset) -> Result<AdaptedAsset, AdapterError>; // format translation
}

pub enum InstallStrategy {
    Symlink,
    Copy,
    Auto,   // try Symlink, fall back to Copy on any error
}
```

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

### 6.6 MCP Runtime — Pre-Build Robustness Design

This section contains the full architectural design for `runtime::mcp::McpHost`, completed before implementation to minimize debugging during build. The unified MCP endpoint is the highest-complexity V1 subsystem.

#### 6.6.1 Topology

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

#### 6.6.2 Tool Namespacing

All registered MCP tools are namespaced by server ID: `github/create_issue`, `firecrawl/scrape`, etc. The hub presents the full namespaced list to IDE clients. On incoming tool call:

1. Parse `tool_name` field; split on first `/` → `(server_id, local_tool_name)`.
2. Enqueue request on `server_id`'s request queue.
3. Strip namespace prefix; forward `local_tool_name` to the child process.
4. Attach original `session_id + request_id`; await response.
5. Return to originating IDE client.

If no namespace separator is present, attempt disambiguation by scanning registered tool names. If ambiguous (two servers offer the same tool name), return a structured error listing the conflicting server IDs.

#### 6.6.3 Process Lifecycle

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

**Spawn sequence:**
1. Resolve binary path from asset manifest.
2. Inject only the env vars declared in `requires.secrets`; use keychain refs to read actual values at spawn time.
3. Set working directory to asset directory (never the hub's own directory).
4. Spawn with `stdin`, `stdout`, `stderr` all piped.
5. Launch three Tokio tasks per server: `stdin_writer`, `stdout_reader`, `stderr_logger`.
6. Register in `McpHost.servers` map.

**Shutdown sequence (graceful + forced):**
1. Send MCP `shutdown` notification.
2. Close stdin pipe.
3. Wait up to 3 seconds for clean exit.
4. If still alive: send `SIGTERM` (Unix) / `TerminateProcess` (Windows).
5. Wait 1 second.
6. If still alive: `SIGKILL` / `TerminateProcess` with force flag.
7. Call `waitpid` to reap zombie.
8. On hub crash or unexpected exit: at next startup, scan for orphaned PIDs from the previous session (stored in `config.toml`); kill any survivors.

#### 6.6.4 Deadlock Prevention

The primary deadlock risk: a child process stops reading its stdin while the hub is blocked trying to write to it, while the child's stdout is full because nobody is reading it.

Mitigations:
- `stdin_writer` and `stdout_reader` run as **independent Tokio tasks** with no shared locks.
- `stdin_writer` uses `tokio::time::timeout(Duration::from_secs(5), ...)` on every write. On timeout: log to Doctor, mark server `restarting`, trigger restart.
- `stdout_reader` uses a bounded internal buffer (1MB). If buffer fills without the client consuming it: log warning, discard oldest data, emit a `context_overflow` event to Doctor.
- Never hold a mutex while awaiting a read or write.

#### 6.6.5 Health Monitoring

```
Every 30 seconds:
  for each server with status == alive:
    send MCP ping
    if no pong within 5 seconds:
      mark status = unresponsive
      increment restart_count
      if restart_count <= 5:
        schedule restart with backoff: 1s, 2s, 4s, 8s, 16s
      else:
        mark status = failed
        emit Doctor error: "MCP server {id} failed 5 restart attempts"
        surface to system tray
```

On restart: `restart_count` resets if the server stays alive for >60 seconds after restart (indicates the earlier crash was transient). Persistent failure keeps the count and eventually surfaces as a persistent Doctor error.

#### 6.6.6 Port Management

1. Attempt to bind `localhost:7474`.
2. If port is taken: try 7475, 7476, 7477, 7478.
3. If all fail: surface configuration error with instructions to free a port.
4. On successful bind: write `{ "mcp_port": NNNN }` to `config.toml`.
5. UI Control Plane → MCP tab displays the current port with a copy button.
6. On port change (user triggered): restart McpHost; notify user to update IDE MCP configs.

**Doctor check:** verify `localhost:[PORT]/mcp` responds to HTTP OPTIONS within 2 seconds. Auto-fix: restart McpHost.

#### 6.6.7 Large Response Handling

MCP tool responses passing through McpHost are checked against a 50KB size threshold:

1. If response ≤ 50KB: forward as-is.
2. If response > 50KB and token optimizer is enabled: run through structural optimizer before forwarding. Log `optimization_applied` event.
3. If response > 50KB and optimizer is disabled: truncate at 50KB with appended message: `[Response truncated at 50KB. Enable Token Optimizer or paginate with tool parameter page=N]`.
4. If response contains binary or base64 data: extract to blob store; replace with a reference URL `hub://blobs/<sha256>`.

#### 6.6.8 Session Management

Each IDE client connection receives a UUID session ID on first connect (stored in memory only, not persisted). Session IDs appear in `mcp_events` log for correlation during debugging. Sessions are stateless by default; server-sent MCP subscriptions (if any server uses them) carry the session ID in the subscription record.

#### 6.6.9 Authentication (V1)

No authentication required by default for `localhost` connections. Optional: generate a random bearer token at hub startup, stored only in memory; enable via Settings → MCP → Require local auth token. V2 adds proper auth for remote/team access.

#### 6.6.10 Error Propagation

All MCP errors are wrapped in a structured `HubMcpError`:

```rust
pub struct HubMcpError {
    pub server_id: String,
    pub tool_name: String,
    pub error_code: McpErrorCode,   // timeout | crash | not_found | namespace_conflict | ...
    pub human_message: String,
    pub raw_error: Option<String>,
    pub doctor_check_id: Option<String>, // deep-links to Doctor auto-fix
}
```

Errors are returned to the IDE as valid MCP error responses with the `human_message` in the `message` field and the `doctor_check_id` in `data`. IDE can display "Check Hub Doctor for details."

### 6.7 Secrets and Composio

`governance::secrets` stores no secret values. It stores keychain references in SQLite and reads actual secrets from the OS keychain at use time: Windows Credential Manager, macOS Keychain, libsecret on Linux via the `keyring` crate.

**Secrets table NULL fix:** global secrets (not scoped to any asset) use `asset_id = '__global__'` as the sentinel value. This avoids SQLite's `NULL != NULL` primary key behavior where multiple rows with `asset_id = NULL` could coexist silently.

**Composio integration:** a single **Connect with Composio** button in Settings handles the OAuth flow and stores the token in keychain under `composio.session`. MCP servers declaring `requires.secrets: [composio.session]` receive only that reference at spawn time. Per-asset secret scoping is enforced at the process boundary.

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

### 7.2 Copy Skill Workflow

The Copy Skill button is a first-class action on every Catalog card and Workbench toolbar. It copies the full skill content (formatted for the current selection of IDE target) to the clipboard as Markdown.

**Workflow:**
1. User selects asset in Catalog; clicks **Copy Skill**.
2. Hub presents a target selector: "Copy for: Claude Code | Codex | VS Code Copilot | Antigravity | Plain Markdown."
3. Content is formatted/adapted for the selected target (see §7.4) and copied to clipboard.
4. User pastes into their IDE conversation.
5. User instructs their AI assistant: "Improve this skill based on [feedback]."
6. User copies the improved skill back from the IDE and uses **Import from Clipboard** in Workbench to register the updated version.

**Import from Clipboard** parses the pasted content, extracts frontmatter, validates against the manifest schema, and presents a diff against the existing version before saving. After import, the hub offers one-click re-installation to all active targets.

### 7.3 Skill Creator v2 Integration

Skill Creator v2 is a Claude skill (authored for Claude Code). The hub's integration has two modes:

**Claude-native mode (primary):** User opens Claude Code, runs the Skill Creator v2 skill, authors or refines a skill through Claude's conversation interface. On completion, Claude writes the skill files to disk. The hub watches for file changes in the skills directories of all installed IDE targets and auto-detects the new/modified skill.

**Watch-and-sync callback:** When Claude Code is detected as installed, the hub registers a filesystem watcher on `~/.claude/skills/` (and OS equivalents). On new/modified skill detection:
1. Hub validates the file against `manifest-schema.json`.
2. If valid: imports into registry, runs install-path smoke test, offers cross-IDE installation via a tray notification.
3. If invalid: surfaces a validation error in Doctor with the specific frontmatter violation.
4. All changes logged to `audit_log`.

This means improvements made to a skill inside Claude Code are automatically reflected in the hub and can be propagated cross-platform with one click.

**Companion mode (for non-Claude target authoring):** When a user wants to create a new skill for Codex or VS Code Copilot specifically, Workbench launches a Monaco editor pre-populated with the correct format template for that target. The Skill Creator v2 logic is not invoked; the user authors directly with format validation hints.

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

### 8.2 Plugin SDK (V1 — Internal First)

The `ai-ide-hub-sdk` crate is developed internally and used to author the five sample extensions before any public release. Publishing to `crates.io` happens only after:

1. The hub team has authored at least three production extensions through the SDK.
2. The extension point interfaces have stabilized under real use.
3. A concrete graduation criteria document is written into `docs/extensions/stability.md`.

This prevents publishing an API that breaks community extensions before the design is validated. The SDK ships as `0.1.0` on crates.io when those criteria are met, with explicit "experimental" labeling. The five `extensions-samples/` repos serve as documentation and dogfood.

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

The eval system in V1 is a **benchmarking tool only**. It measures asset performance; it does not generate candidates, modify assets, or run sandboxed trials. The auto-improvement loop (candidate generation, E2B execution, human diff approval) is V2.

### 10.1 Trait

```rust
pub trait EvalHarness: Send + Sync {
    fn id(&self) -> &str;
    fn supported_kinds(&self) -> &[AssetKind];
    async fn run(&self, asset: &Asset, dataset: &EvalDataset) -> EvalResult;
}
```

### 10.2 V1 Harnesses

- `skill-prompt-eval`: runs a skill against `(input, expected_signal)` pairs; scores via LLM-as-judge. V1 dataset priority: 20 starter skills × 5–10 fixtures each.
- `mcp-tool-eval`: calls MCP tools with fixture inputs; asserts shape and latency.
- `prompt-pack-eval`: coherence and format compliance.
- `agents-md-eval`: convergence-time comparison (with vs. without AGENTS.md).

Datasets live at `assets/<id>/evals/` for small fixtures or in the content-addressed blob store for large ones.

### 10.3 Eval Results Usage

Eval results are used for: Catalog sort-by-eval-score, Doctor "asset score regressed" alerts, token optimizer impact display (before/after optimizer enable), and user-facing benchmarks in the asset detail pane. No autonomous modification of assets based on eval results in V1.

---

## 11. MCP Event Logging

### 11.1 Why Not Full Payload Logging

The original v1.0 spec logged every MCP tool call with a `log_blob BLOB` directly in SQLite to power the auto-improvement loop. This approach has two compounding problems:

1. **Database bloat**: MCP tool responses frequently include large code blocks, base64-encoded images, or paginated data. Logging every payload can cause the SQLite database to reach gigabytes within days of active use, degrading catalog query performance for the entire UI.
2. **The primary consumer (auto-improvement) is now V2**: without candidate generation and the improvement pipeline, full payload logging has no justified consumer in V1.

### 11.2 V1 Lightweight Solution

The `mcp_events` table (§5.3) stores metadata only:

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

This metadata is sufficient for all V1 consumers:
- **Doctor alerts**: detect crash rates, latency regressions, error patterns.
- **Token optimizer display**: before/after token savings without storing actual content.
- **Popularity scoring**: which tools are used most frequently.
- **Telemetry**: aggregate usage statistics (local only in V1).

### 11.3 Retention and Cleanup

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

**Catalog** (default landing): full-text search + filter chips (kind, IDE target, capability, trust tier, popularity range, optimizer compatibility, compatibility status). Card grid: name, author, stars, downloads, composite eval score, installed status, compatibility badge. Sort: relevance / stars / downloads / recently-updated / eval-score / least-context-cost. Right detail pane: rendered `SKILL.md` + `README.md` + screenshots + multi-target install button + Copy Skill button.

**Workbench**: Monaco split-pane. Left tree: active asset file structure. Right: editor + frontmatter validator + eval runner + preview pane. New Skill launches Skill Creator v2 wizard. Import from Clipboard action. Build / Test / Publish action bar.

**Control Plane** (three tabs):
- *Doctor*: structured health tree, severity-colored, with auto-fix buttons inline and deep-links to docs.
- *MCP*: running servers, restart controls, log tail (from `mcp_events`), unified-endpoint URL + port with copy button, per-server crash rate and latency graphs, namespace conflict warnings.
- *Updates*: per-module update status, pending updates, update history, rollback buttons. (See §14.)

**Settings**: features, IDEs, secrets, theme, optimizer aggressiveness, MCP port, update schedule, audit log export.

**Onboarding** (first-run wizard): IDE detection → enable features → connect Composio (optional) → Skills-Manager migration (if detected) → install first skills. Target: <90 seconds for a fresh user with no prior tools installed.

**Command Palette** (`Cmd/Ctrl+K`): fuzzy search over docs + catalog + commands.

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

### 13.2 Strategies (V1)

| Strategy | Approach | Typical savings | Default |
|---|---|---|---|
| Lossless | Dedupe, whitespace normalization, comment stripping | 15–30% | ON |
| Structural | Section pruning by relevance scoring; pagination; Progressive Disclosure | 30–60% | OFF (opt-in per asset) |
| Compressive | LLMLingua-2-style via small local model | 50–80% | **V2 only** |

The compressive strategy requires a local model runtime (model selection and runtime — candle vs. mistral.rs vs. remote API — requires a dedicated design spike before V2 implementation begins). Shipping the compressive strategy without resolving this dependency would introduce a third-party API latency on every MCP call, which conflicts with the hub's local-first design.

Each strategy is a Rust trait impl. Custom strategies plug in via the SDK (§8.1).

### 13.3 Aggressiveness Slider

Settings → Token Optimizer:
- ON/OFF toggle.
- 0–100% slider. 0 = none. 30 = lossless only. 60 = + structural. (80+ = compressive, available in V2.)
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

### 14.5 Update Notification UI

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
5. MCP runtime spawns and supervises Composio, Firecrawl, Playwright, E2B, GitHub, and Figma simultaneously; unified `localhost:[PORT]/mcp` endpoint responds correctly to MCP protocol.
6. MCP runtime survives: server crash + auto-restart, concurrent requests from two IDE clients, a deliberately deadlocked server (detected and restarted within 10 seconds), and a port conflict (fallback to next port).
7. Doctor reports the correct health status for all MCP checks after each of the above failure scenarios.
8. Composio OAuth flow completes end-to-end; token stored to keychain; subsequent runs reuse without re-auth.
9. Skill Creator v2 watch-and-sync callback: a skill authored in Claude Code is auto-detected, validated, and offered for cross-IDE installation.
10. Copy Skill workflow: clipboard output for each of the 4 V1 adapter formats is correctly formatted.
11. Import from Clipboard: a pasted skill with valid frontmatter imports, diffs against catalog version, and re-installs correctly.
12. Cross-IDE compatibility: a `SKILL.md` skill installs to VS Code Copilot and Codex with correct format adaptation and capability-mismatch warnings.
13. Conflict resolution: all three conflict types (MCP name, skill ID, install path) surface the correct dialog and execute each resolution option correctly.
14. Symlink-first: installs create symlinks by default; automatic fallback to copy is exercised and verified in CI.
15. Doctor produces structured diagnoses for 30+ built-in checks; auto-fix executes correctly for each fix it offers.
16. In-app documentation renders all `docs/` MDX; `Cmd/Ctrl+K` palette finds documents, assets, and commands.
17. Plugin SDK: five WASM sample extensions build, install, and run.
18. Token optimizer: lossless and structural strategies measurably reduce tokens; aggressiveness slider impacts evals as advertised.
19. CLI supports `install`, `uninstall`, `list`, `doctor`, `mcp`, `evals`, `extensions` subcommands with `--json` output.
20. Audit log records all required event types; JSON export works.
21. App auto-update: update check, download, apply, and rollback all function end-to-end in a test environment.
22. Module updates: at least one asset module and the security scanner update on schedule; rollback restores previous version.
23. Skills-Manager migration wizard: detects a test Skills-Manager installation and imports skills correctly.
24. MCP event log: `mcp_events` table populates correctly on tool calls; 30-day cleanup job runs and removes expired rows.
25. Telemetry stays local-only; no outbound upload in V1 binaries.
26. Light mode and dark mode both fully implemented; toggle in Settings; respect OS preference by default; all UI surfaces pass WCAG AA contrast in both modes.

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
| MCP runtime more complex than estimated | Medium | High | §6.6 pre-build design reduces unknown unknowns; start integration testing in week 2 |
| Antigravity adapter blocked by missing docs | Medium | Low (V1 ships stub) | Stub ships; full impl in V1.1 if unblocked |
| Plugin SDK design proves wrong | Medium | Medium | WASM-only reduces surface; internal-first strategy; `0.x` buys breakage latitude |
| Eval harnesses noisier than expected | High | Low (no auto-modification in V1) | Benchmarking only; no autonomous action on noisy evals |
| Tauri 2 breaking changes during build | Low | Medium | Pin to specific Tauri 2 minor version; track upstream changelogs |
| Single-developer velocity | High | High | V1.1 exists as a pressure valve; 4 adapters instead of 10; auto-improvement deferred |
| Symlink permission issues on Windows | High | Low | Copy fallback is the mitigation; Doctor check identifies and auto-fixes |
| Skills-Manager format unreadable | Medium | Low | Fallback to directory scan; migration is a convenience, not a blocker |

### 17.3 Explicit Non-Scope (Anti-Scope-Creep)

- Cloud sync, team workspaces, hosted backend (V2 — see §21.6, §21.7).
- Auto-improvement loop — candidate generation, E2B sandboxing, diff approval (V2 — see §21.4).
- Native dylib extensions (V2 with explicit user consent — see §21.5).
- Compressive token optimizer (V2 after Local LLM Acceleration lands — see §21.2, §21.3).
- Local LLM Acceleration — `LocalLlmProvider`, GGUF runtime, hardware detection, model downloads, semantic catalog search, LLM-assisted Doctor / conflict resolution / IDE adaptation (V2 — see §21.2).
- Cloud telemetry opt-in upload (V2 — see §21.8).
- Mobile clients (V3+ — see §21.10).
- Integrated AI chat interface for testing skills (out of scope — see §21.10).
- Replacing any IDE's own UI.
- Becoming a model gateway / API router.

---

## 18. Phased Roadmap

| Phase | Focus | Target Duration | Gating Criterion |
|---|---|---|---|
| **V1** | 4 adapters + MCP runtime + catalog (50 assets) + Doctor + Skill Creator + manual edit + auto-update + conflict resolution + migration | 12–16 weeks | All 25 AC pass; clean install on 3 platforms |
| **V1.1** | Remaining 6 adapters + full 250 asset catalog + extended test matrix (see §21.9) | 6–8 weeks post-V1 | All V1.1 adapters pass CI; smoke + extended tiers pass |
| **V2** | Local LLM Acceleration + compressive optimizer + auto-improvement loop + plugin SDK public release + dylib extensions + cloud sync + workspaces + telemetry upload (see §21 for full design detail per item) | Separate planning cycle | V1.1 stable for 30+ days; trigger conditions in §21.12 |
| **V3+** | Mobile, integrated AI chat (see §21.10) | TBD | V2 stable |

> **Long-term thinking is preserved in §21 V2+ Roadmap Detail.** Each deferred item there has rationale, design sketch, V1 marker locations, and acceptance criteria — so V2 planning starts with context, not a blank page.

---

## 19. Glossary

- **Adapter** — Rust impl of `IdeAdapter` for a specific IDE (Claude Code, Codex, etc.).
- **Asset** — anything cataloged: skill, MCP server, agent, prompt pack, IDE rule, webhook template, script, policy pack, AGENTS.md, extension.
- **Blob store** — content-addressed on-disk file store for large objects (eval logs, rollback snapshots). Files addressed by SHA-256; never stored in SQLite.
- **Composio** — managed OAuth platform for 250+ enterprise services. Used as single consent layer.
- **Doctor** — diagnostic engine and its CLI/UI surfaces.
- **E2B** — secure cloud microVM service for sandboxed code execution. (V2 only in revised scope.)
- **Eval harness** — reusable benchmarking engine; pluggable per asset kind. V1: benchmarks only.
- **Hub** — this app.
- **IDE target** — one of the AI dev tools the hub installs assets into. V1: Claude Code, Codex, Antigravity, VS Code Copilot.
- **MCP** — Model Context Protocol; standard for connecting LLMs to tools.
- **McpHost** — Tokio-based supervisor managing MCP child processes and the unified endpoint.
- **Progressive Disclosure** — Anthropic's three-stage skill loading pattern (metadata → instructions → resources).
- **SKILL.md** — de facto manifest format for portable skills across Claude Code, VS Code/Copilot, Codex, and Gemini-compatible tools.
- **Symlink-first** — install strategy that creates OS symlinks into the hub's central asset store; falls back to file copy on error or platform limitation.
- **Token optimizer** — runtime subsystem reducing tokens at four chokepoints. V1: lossless + structural only.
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

### 21.2 Local LLM Acceleration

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

### 21.3 Compressive Token Optimizer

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

### 21.4 Auto-Improvement Loop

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

### 21.5 Native Dylib Extensions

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

### 21.6 Cloud Sync Across Machines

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

### 21.7 Team Workspaces & Private Registries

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

### 21.8 Cloud Telemetry Opt-in Upload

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

### 21.9 V1.1 Items

These are *not* V2; they are the V1.1 follow-on milestone (~6-8 weeks post-V1).

#### 21.9.1 Six Additional IDE Adapters

`Cursor`, `Windsurf`, `Cline`, `RooCode`, `ClaudeDesktop`, `MSCopilot`.

**V1 marker:** `crates/adapters/src/lib.rs` — adapter registration list with WASM extensions documented.

#### 21.9.2 Full 250-Asset Catalog

V1 ships 50 priority assets; V1.1 ships the rest.

**V1 marker:** `assets/seed/manifest.toml` — list of 50 V1 entries with V1.1 entries commented out.

#### 21.9.3 Full Install-Path Test Matrix

V1 runs smoke tier in CI; V1.1 enables extended tier on every PR and full tier nightly.

**V1 marker:** `.github/workflows/test.yml` — extended tier currently runs nightly-only.

---

### 21.10 V3+ Items (Notes Only)

Listed for completeness; no V1 markers needed.

- **Mobile clients (iOS/Android):** Tauri 2 supports mobile targets, but the value proposition for mobile is unclear (developers don't manage AI assets on phones). Reconsider only if a clear use case emerges.
- **Integrated AI chat for testing skills:** Skills-Manager's roadmap, not ours. Out of scope for our hub.

---

### 21.11 Build-Time Inventory (regenerated by tooling)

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

### 21.12 V2 Planning Trigger

V2 planning begins when **any** of the following hold:

1. V1 ships and remains stable in production for 30 consecutive days.
2. V1.1 ships completing the 10-IDE adapter matrix.
3. A community contributor lands a `LocalLlmProvider` extension via the SDK, demonstrating that §21.2 can be unblocked externally.
4. User-driven priority shift makes a specific V2 item the most valuable next investment.

When V2 planning begins, the first action is: re-read §21 in full, validate that each item's design sketch still matches current ecosystem reality, and decompose the highest-priority items into a V2 spec following the same brainstorming → spec → plan flow as V1.
