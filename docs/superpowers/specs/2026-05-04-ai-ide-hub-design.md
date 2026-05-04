---
title: AI IDE Hub — Design Specification
status: Approved (brainstorm phase)
date: 2026-05-04
author: tmsch <schmoyertm@gmail.com>
scope: V1 (Phase 1) — full control plane
license: MIT (planned)
---

# AI IDE Hub — Design Specification

## 1. Executive summary

The AI IDE Hub is a cross-IDE **control plane** for AI development assets — skills, MCP servers, agents, prompt packs, IDE rules, webhooks, scripts, `AGENTS.md` packages, and policy packs — managed centrally across ten AI coding tools: Claude Code, Codex, VS Code with Copilot, Cursor, Windsurf, Antigravity, Cline, RooCode, Claude Desktop, and MS Copilot.

The hub is built as a **Tauri 2 + React 19 + Rust** desktop app. It ships as cross-platform installers (`.msi`, `.dmg`, `.deb`/`.AppImage`/`.rpm`). Frontend uses Tailwind CSS v4, Radix UI primitives, and Monaco Editor. Backend is split into focused Rust crates: `registry`, `adapters`, `runtime`, `governance`, `shared`. Local state lives in SQLite via `sqlx`; secrets live in the OS keychain via the `keyring` crate (or equivalent — exact crate selection deferred to implementation); never on disk.

V1 ships the entire control plane: 250+ pre-loaded seed assets (from the Complete Skills Installation List), all 10 IDE adapters, MCP runtime with a unified `localhost:7474/mcp` endpoint that other IDEs can point at, Composio OAuth integration, eval-driven auto-improvement loop with mandatory human approval, embedded Skill Creator v2, in-app documentation, Doctor diagnostics with auto-fix actions, a public plugin SDK with five extension points, and a configurable token optimizer.

This is a **personal-first** project intended for eventual open-source release on GitHub under MIT. V1 is single-user / single-machine. V2+ adds workspaces, sync, and team governance.

## 2. Problem and motivation

AI development has fragmented across ten-plus tools that each need their own skill folders, rule files, MCP configs, prompt packs, and agent definitions. A developer who uses Claude Code in the terminal, Cursor for inline edits, Codex for background DevOps, and Antigravity for agentic work spends a meaningful share of their week:

- Hunting for the right skill across `awesome-copilot`, Anthropic's official repo, Composio's listings, Firecrawl's curated set, agensi.io, and dozens of personal GitHub repos.
- Copy-pasting `SKILL.md`, `.cursorrules`, AGENTS.md, and tool-specific manifest files into the right per-tool path on the right OS.
- Re-configuring the same MCP servers (Firecrawl, Playwright, GitHub, E2B, Figma, Composio) inside every tool's settings.
- Diagnosing why a skill works in Claude Code but not Codex, or why Cursor doesn't see the rule file they just wrote.
- Re-pasting API keys into N different configs whenever a token expires.

Existing skill-management apps (notably Skills-Manager.exe, the closed-source Tauri app the user already has installed) cover only the symlink-sync layer and only for a few tools. They do not search, sort by popularity, run evals, manage MCP runtime, handle OAuth, run install-path verification tests, or expose extension points.

The hub fills this gap.

## 3. Audience and scope

### 3.1 Primary audience

Solo developers who run two or more AI coding tools and want one place to discover, install, configure, run, diagnose, and continuously improve their AI assets. Build for the user; design for an eventual public OSS release.

### 3.2 In scope for V1

- Catalog: browse, search, sort, filter 250+ pre-loaded assets plus user-imported and user-authored ones.
- Install/uninstall: one-click multi-target installation. Each install is verified by an automated install-path test.
- Adapters for 10 IDE targets.
- MCP runtime: spawn, supervise, restart MCP server processes; expose unified `localhost:7474/mcp` endpoint.
- Composio integration for OAuth across 250+ enterprise platforms.
- Skill Creator v2 (embedded mode, companion mode, custom mode).
- Eval harness with per-asset-kind specializations.
- Auto-improvement loop with mandatory human-approval gate.
- Doctor diagnostics: 30+ built-in checks across IDE, MCP, secrets, filesystem, network categories. Auto-fix where safe.
- Token optimizer with three strategies (lossless, structural, compressive) and a per-asset override system.
- In-app documentation system: MDX bundled in the binary, command-palette searchable, deep-linked from Doctor.
- Plugin SDK: five extension points (`adapter`, `marketplace-source`, `asset-kind`, `eval-harness`, `runtime`), WASM and dylib formats, signed manifests, sample extensions.
- CLI sibling (`hub` binary) for scripting and CI use.
- Audit log + telemetry (local, opt-in for upload).

### 3.3 Out of scope for V1

- Cloud sync across machines (V2).
- Team workspaces and private registries (V2).
- Hosted backend, billing, accounts (deferred indefinitely; OSS-friendly bias).
- Mobile clients (V3 if at all).
- Integrated AI chat interface for testing skills (Skills-Manager's roadmap; not ours in V1).

### 3.4 Non-goals

- Replacing any IDE. The hub never edits open files in another tool; it manages assets.
- Becoming a model gateway. Routing decisions stay with the IDEs themselves; the hub configures, it does not proxy.
- Becoming a generic workflow automation platform. n8n integration is an asset kind, not a rebuild.

## 4. Architecture

### 4.1 Five layers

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
│  layer           Eval harness · auto-improvement · token         │
│                  optimizer · webhook execution · local HTTP API  │
├──────────────────────────────────────────────────────────────────┤
│  Adapter         Per-IDE install logic · path resolution         │
│  layer           Format translation (SKILL.md, .cursorrules,     │
│                  Antigravity workflows, Codex plugin manifests)  │
├──────────────────────────────────────────────────────────────────┤
│  Registry        SQLite catalog · manifest schema · versioning   │
│  layer           Marketplace sources · content-addressed blobs   │
└──────────────────────────────────────────────────────────────────┘
```

### 4.2 Project layout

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
│   ├── components/                         shared components
│   ├── hooks/
│   │   └── useFeature.ts                   feature flag hook
│   └── lib/
│       └── invoke.ts                       wrappers around tauri.invoke
├── src-tauri/
│   ├── Cargo.toml
│   ├── src/main.rs                         Tauri entrypoint
│   └── crates/
│       ├── shared/                         types, errors, manifest schema
│       ├── registry/                       SQLite, sqlx, migrations
│       ├── adapters/                       IdeAdapter trait + 10 impls
│       ├── runtime/                        MCP, sandbox, evals, optimizer
│       ├── governance/                     secrets, audit, policies
│       └── sdk/                            ai-ide-hub-sdk (public crate)
├── tests/
│   ├── install-paths/                      JSON test cases
│   └── integration/
├── docs/                                   MDX, bundled into the binary
├── extensions-samples/                     5 sample extensions
└── cli/                                    `hub` binary (separate target)
```

### 4.3 IPC model

The React frontend never touches the filesystem, network, or processes directly. All side-effecting work flows through Tauri commands:

```rust
#[tauri::command]
async fn install_skill(asset_id: String, targets: Vec<String>) -> Result<InstallReport, HubError>
```

Frontend calls `invoke('install_skill', { assetId, targets })`. Streaming progress uses Tauri events. This boundary is the security gate: every command validates inputs, checks permissions, and logs to the audit trail.

## 5. Canonical asset model

### 5.1 Asset kinds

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
| `extension` | Hub plugin (V1, see §7) | community adapters, custom marketplace sources |

### 5.2 Manifest format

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
homepage: https://obra.ai/superpowers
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
optimizer_max_level: structural          # opt: cap on token-optimizer aggressiveness
install:
  source: { type: git, url: https://github.com/obra/superpowers, ref: v5.0.7 }
  layout: skill
  post_install: [scripts/postinstall.sh]
tests:
  install_path: tests/superpowers.install.json
  smoke: scripts/smoke.sh
```

The schema is validated against a JSON Schema document at `src-tauri/crates/shared/manifest-schema.json`. Unknown top-level fields are rejected (strict mode); unknown nested fields under `requires` and `evals` are preserved verbatim for forward compatibility.

### 5.3 Storage schema

Postgres-style schema running on SQLite (the dialect overlap is comprehensive enough for V1):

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
  source          TEXT NOT NULL              -- registry source id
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
  id            INTEGER PRIMARY KEY,
  asset_id      TEXT NOT NULL REFERENCES assets(id),
  target        TEXT NOT NULL,
  version       TEXT NOT NULL,
  status        TEXT NOT NULL,                -- installed | broken | drifted
  installed_at  TEXT NOT NULL,
  install_path  TEXT NOT NULL
);

CREATE TABLE eval_runs (
  id            INTEGER PRIMARY KEY,
  asset_id      TEXT NOT NULL REFERENCES assets(id),
  harness       TEXT NOT NULL,
  score         REAL,
  started_at    TEXT NOT NULL,
  finished_at   TEXT,
  log_blob      BLOB
);

CREATE TABLE secrets (
  name              TEXT NOT NULL,
  asset_id          TEXT REFERENCES assets(id),    -- null = global
  keychain_ref      TEXT NOT NULL,                  -- not the secret itself
  created_at        TEXT NOT NULL,
  PRIMARY KEY (name, asset_id)
);

CREATE TABLE audit_log (
  id        INTEGER PRIMARY KEY,
  ts        TEXT NOT NULL,
  source    TEXT NOT NULL,                          -- ui | cli | scheduled | extension
  actor     TEXT,                                   -- user id when multi-user (V2)
  action    TEXT NOT NULL,
  subject   TEXT NOT NULL,
  before    TEXT,
  after     TEXT
);

-- All tables include a nullable workspace_id column ready for V2 multi-tenant.
```

Migrations live under `src-tauri/crates/registry/migrations/` and are applied on startup using `sqlx::migrate`.

## 6. Core subsystems

### 6.1 IDE adapters

```rust
pub trait IdeAdapter: Send + Sync {
    fn id(&self) -> &str;
    fn detect(&self) -> DetectionResult;
    fn install(&self, asset: &Asset) -> Result<InstallReport, AdapterError>;
    fn uninstall(&self, asset_id: &str) -> Result<(), AdapterError>;
    fn list_installed(&self) -> Vec<InstalledRef>;
    fn supported_kinds(&self) -> &[AssetKind];
    fn install_path(&self, kind: AssetKind) -> PathBuf;
}
```

V1 ships ten implementations: `ClaudeCode`, `ClaudeDesktop`, `Codex`, `VSCodeCopilot`, `Cursor`, `Windsurf`, `Antigravity`, `Cline`, `RooCode`, `MSCopilot`. Each lives in `src-tauri/crates/adapters/src/<id>.rs`.

Each adapter is a unit-testable module. Detection logic, install-path resolution, and format translation must be covered by `cargo test` plus the install-path matrix tests.

### 6.2 Autodetect

`adapters::detection::detect_all()` runs every adapter's `detect()` in parallel using Tokio. Returns a `DetectionReport` with one entry per IDE, each containing: `installed`, `version`, `install_path`, `config_path`, plus a structured `not_found_reason` when negative. Cached for 60 seconds; invalidated by Settings changes or on user-triggered refresh.

The not-found reason matters. Skills-Manager's autodetect tells the user nothing useful when it fails. Ours tells them exactly which paths were probed and why each missed.

### 6.3 Install-path verification tests

JSON-driven matrix under `tests/install-paths/`. One file per `(asset, target, platform)`:

```json
{
  "asset": "frontend-design",
  "target": "claude-code",
  "platform": "win32",
  "expected_path": "%USERPROFILE%/.claude/skills/frontend-design",
  "expected_files": ["SKILL.md", "scripts/", "resources/"],
  "expected_frontmatter": { "name": "frontend-design", "version": ">=1.0" },
  "post_install_check": "claude --list-skills | grep frontend-design"
}
```

`Doctor::verify_install` reads these and runs the checks. The same code path runs in `cargo test` (CI) and at runtime (Doctor). Single source of truth.

### 6.4 MCP runtime

`runtime::mcp::McpHost` is a Tokio-based supervisor that:

- Spawns each declared MCP server as a child process with stdio piped through an `mcp_protocol::StdioTransport` adapter.
- Health-monitors via the MCP `ping` method; auto-restarts on crash with exponential backoff (max five attempts before surfacing an error to the UI).
- Exposes a unified MCP endpoint at `localhost:7474/mcp`. Other IDEs (Claude Desktop, Cursor, etc.) point their MCP client config at this URL; the host multiplexes by tool name.
- Logs every tool call into `eval_runs` for auto-improvement.
- Per-tool resource limits (CPU, memory, network) where the host OS supports them (cgroups on Linux, Job Objects on Windows, sandbox-exec on macOS).

V1 ships pre-configured support for Composio, Firecrawl, Playwright, E2B, GitHub, Figma, plus generic spawning for any user-installed MCP server.

### 6.5 Secrets and Composio

`governance::secrets` stores no secret values. It stores keychain references (`keychain_ref`) in SQLite and reads the actual secrets from the OS keychain at use time via the `keyring` crate (Windows Credential Manager, macOS Keychain, libsecret on Linux).

Composio integration: a single `Connect with Composio` button in Settings handles the OAuth dance and stores the resulting token in keychain under `composio.session`. Every MCP server that needs an external credential can declare `requires.secrets: [composio.session]` and the runtime injects only that reference at spawn time.

Per-asset secret scoping is enforced at process boundary: an MCP server only sees the env vars its manifest requires. No accidental leakage between services.

## 7. Modularity and extensibility

### 7.1 Two distinct layers

**Layer 1: User feature toggles (no recompile).** First-run onboarding and Settings expose three checklists:

1. *Which IDEs do you use?* (10 items)
2. *Which asset kinds do you want to manage?* (9 items from §5.1)
3. *Which advanced subsystems?* (MCP runtime, Composio, auto-improvement, telemetry, sandboxing)

Selections are stored in `%APPDATA%/ai-ide-hub/config.toml`. Each subsystem checks its flag at startup; React UI uses a `useFeature(flag)` hook; disabled subsystems unload cleanly without leaving processes or broken state.

**Layer 2: Third-party extensions (load-time pluggable).** Extensions are assets with `kind: extension`. Five extension points:

| Extension point | Adds | Trait |
|---|---|---|
| `adapter` | New IDE | `IdeAdapter` |
| `marketplace-source` | New asset registry | `MarketplaceSource` |
| `asset-kind` | New asset type | `AssetKindHandler` |
| `eval-harness` | New eval method | `EvalHarness` |
| `runtime` | Alternate runtimes/transports | `RuntimeProvider` |

Two formats: WASM components (default, sandbox-safe via `wasmtime`) and native dylibs (high-perf, requires explicit user consent on first load). Manifests must be signed with `ed25519`; unsigned extensions show a yellow warning and require approval.

### 7.2 Plugin SDK (V1)

Public Rust crate `ai-ide-hub-sdk` published to `crates.io` from day one. Exports:

- The five extension-point traits.
- WASM component bindings via `wit-bindgen` and `.wit` interface definitions.
- A test harness for extension authors (`#[aih_test]` macro that loads an extension into a stub host).
- Five sample extension repos under `extensions-samples/` (one per extension point) that double as documentation.

The SDK ships as `0.1.0` with explicit experimental labeling. Stability promises kick in at `1.0`, after the hub team has shipped at least three of its own extensions through the SDK and confirmed the design.

### 7.3 Cargo features

The Rust crates use Cargo `[features]` so power users can compile lighter binaries:

```toml
[features]
default = ["all-adapters", "mcp-runtime", "composio", "improver", "telemetry"]
all-adapters = ["claude-code", "claude-desktop", "codex", ...]
claude-code = []
codex = []
# etc.
```

This is a polish item, not a V1 distribution feature; the public installer ships the full feature set.

## 8. Doctor, diagnostics, and in-app documentation

### 8.1 Doctor engine

```rust
pub trait HealthCheck: Send + Sync {
    fn id(&self) -> &str;
    fn category(&self) -> Category;
    fn check(&self) -> Diagnosis;
}

pub struct Diagnosis {
    pub severity: Severity,           // ok | info | warn | error
    pub summary: String,
    pub detail: String,
    pub remediation: Option<Remediation>,
    pub docs_link: Option<DocId>,
    pub auto_fix: Option<AutoFixFn>,
}
```

V1 categories and indicative checks:

- **IDE**: detect works, install path writable, symlink permission (Windows), version supported.
- **Asset**: files present, frontmatter valid, content hash matches, smoke test passes.
- **MCP**: each server alive, heartbeat responsive, stdio not deadlocked, `localhost:7474` bound.
- **Secrets**: keychain accessible, every required secret resolvable, Composio token not expired.
- **Filesystem**: skills dir writable, free disk space, no orphaned symlinks.
- **Network**: marketplace endpoints reachable, GitHub API rate-limit not exhausted.

Three surfaces:
- CLI: `hub doctor` with optional `--json` output.
- UI: Control Plane → Doctor tab, structured tree, inline auto-fix buttons.
- Background: every 30 minutes, errors surface to the system tray.

### 8.2 Auto-fix library

Every `Diagnosis` may carry an `AutoFixFn`. Built-in fixes V1:

- Re-symlink + restart Claude Code when a skill is installed but invisible.
- Re-pull and reset config when an MCP server keeps crashing.
- Relocate to canonical Windows path when wrong path detected.
- Drift resolver: diff the installed file against the cataloged version and prompt revert / accept / fork.

Every auto-fix runs under `--dry-run` first when invoked from UI. All fixes log to `audit_log`.

### 8.3 In-app docs

Source: MDX files in `docs/` at the repo root. Bundled into the binary via `include_dir!`. Rendered in-app by a small MDX renderer. Same files render to a public website (when the project goes OSS) and to `cargo doc`.

Structure:
```
docs/
├── getting-started/
├── concepts/
├── ide-targets/
├── subsystems/
├── reference/
├── extensions/
└── troubleshooting/
```

Three access patterns:
1. `Cmd/Ctrl+K` opens a fuzzy search over docs + catalog + commands.
2. `?` icon on every UI panel deep-links to the relevant doc page.
3. Doctor errors surface a "Read the docs" link to the exact page anchor.

Asset-level docs (each asset's own `SKILL.md` and `README.md`) render inline in the Catalog detail pane when an asset is selected.

## 9. Skill Creator v2, evals, and auto-improvement

### 9.1 Skill Creator v2 integration

Three modes:

- **Embedded**: hub bundles Skill Creator v2 logic as a vendored skill. New Skill in Workbench launches a side-pane wizard that calls the local Anthropic SDK; output writes to the skills directory and registers in the registry.
- **Companion**: if Claude Code is installed locally, Workbench can hand off to its Skill Creator v2 in a terminal pane (via `tauri-plugin-shell`); files are imported on completion.
- **Custom**: Workbench Monaco editor with kind-specific templates. Manual SKILL.md scaffolding plus a sidecar `evals.yaml`.

All three produce the same `Asset` schema.

### 9.2 Eval harnesses

```rust
pub trait EvalHarness: Send + Sync {
    fn id(&self) -> &str;
    fn supported_kinds(&self) -> &[AssetKind];
    async fn run(&self, asset: &Asset, dataset: &EvalDataset) -> EvalResult;
}
```

V1 harnesses:

- `skill-prompt-eval` — runs a skill against `(input, expected_signal)` pairs, scores via LLM-as-judge.
- `mcp-tool-eval` — calls MCP tools with fixture inputs, asserts shape and latency.
- `prompt-pack-eval` — coherence and format compliance.
- `agents-md-eval` — convergence-time-with-vs-without comparison.

Datasets live at `assets/<id>/evals/` for small fixtures or in a content-addressed local blob store for large ones.

### 9.3 Auto-improvement loop

Strict invariant: **never modifies production assets autonomously**.

Pipeline:

1. **Trigger**: weekly cron, on-demand, or on Doctor-detected score regression.
2. **Candidate generation**: Skill Creator v2 re-runs against the target asset using captured failures as new training signal, producing N variants in a sandbox directory.
3. **Eval**: each candidate runs against the asset's dataset plus a regression dataset of historical inputs. Any regression on any metric rejects the candidate.
4. **Sandbox trial**: surviving candidates execute in an E2B microVM (with local Docker fallback) under timeout, memory, and network limits.
5. **Human approval**: UI surfaces a diff view with eval deltas, security scan, sandbox traces. User clicks **Promote** or **Reject**. Promotion creates a new version row; old version stays for rollback.
6. **Audit**: every step recorded in `eval_runs` and `audit_log`.

Disabled by default. User opts in per-asset or globally in Settings → Auto-Improvement.

### 9.4 Telemetry

Events: `install`, `uninstall`, `tool_call`, `eval_run`, `doctor_check`, `auto_fix_applied`, `optimization_applied`. Stored locally in SQLite. Powers candidate selection, popularity scoring, Doctor alerts ("MCP server crashed 4 times today"), and the token-optimizer impact display.

Optional opt-in (V2+, behind a flag) to anonymized cloud aggregation.

## 10. UX, security, and governance

### 10.1 Primary screens

**Catalog** (default landing): top bar full-text search plus filter chips (kind, IDE target, capability, trust tier, popularity range, optimizer compatibility). Card grid: name, author, stars, downloads, composite eval score, installed status. Sort: relevance / stars / downloads / recently-updated / eval-score / least-context-cost. Right detail pane on selection: rendered `SKILL.md` + `README.md` + screenshots from `assets/` + multi-target install button.

**Workbench**: Monaco split-pane. Left tree: file structure of the active asset folder. Right: editor + frontmatter validator + eval runner + preview pane simulating how Claude/Codex would consume the asset. New Skill launches Skill Creator v2. Build / Test / Publish action bar.

**Control Plane** with three tabs:

- *Doctor*: structured health tree, severity-colored, with auto-fix buttons inline.
- *MCP*: running servers, restart controls, log tail, unified-endpoint URL with copy button, per-server resource graphs.
- *Improver*: eval queue, candidate diffs, promote/reject buttons, telemetry charts of token savings + score impacts.

Plus: Settings (features, IDEs, secrets, theme, optimizer aggressiveness), Onboarding (first-run wizard), Command Palette (Cmd/Ctrl+K).

Theme tokens come from the existing HTML mockup at `Docs/ai-ide-hub-plan.html`: warm cream `#f7f6f2`, surface `#f9f8f5`, primary teal `#01696f`, plus the Cabinet Grotesk + Satoshi font pair.

### 10.2 Security model (defense in depth)

Mapped from the five vulnerability categories in *AI IDE Asset Hub: System Design and Strategy Report*:

1. **Context integrity**: manifests validated against schema; SKILL.md parsed in strict mode; marketplace-fetched content stored content-addressable so tampering is detectable.
2. **Authentication**: keychain-only secret storage; Composio for OAuth; never store API keys in SQLite or files; per-asset secret scoping.
3. **Privilege escalation**: each Rust subsystem runs least-privileged; MCP processes spawn with restricted env vars and working directory; symlink validation rejects paths that escape the configured skills dir.
4. **Supply chain**: `codex-plugin-scanner` runs on every install and warns on assets unscanned >30 days; signed packages preferred; unsigned assets carry a yellow warning badge.
5. **Context overload**: MCP responses passed through a tokenization proxy when >50KB; oversized responses summarized + linked rather than pasted into LLM context. See §11 for the full token optimizer.

### 10.3 Governance

- **Audit log**: every install/uninstall/promote/auto-fix/secret-access logged with timestamp, source (UI/CLI/scheduled/extension), actor, before/after. Stored immutable in `audit_log`. Viewable in Control Plane → Settings → Audit Log; exportable as JSON.
- **Trust tiers**: assets tagged `verified` (signed + scanned + eval'd), `community` (scanned + reviewed), `experimental` (else). Catalog UI shows trust badge prominently. Settings has a "block experimental" toggle.
- **Workspace mode (V2 readiness)**: every table includes a nullable `workspace_id` column so V2 can layer in shared registries without migration pain.

### 10.4 Documentation deliverables

Bundled in the binary and on the public site:

- Asset reference (full schema + worked examples per kind).
- IDE target reference (10 IDEs: detection logic, install paths, gotchas, troubleshooting).
- Extension SDK guide (quickstart + per-extension-point how-to + 5 samples).
- CLI reference (every `hub` subcommand with examples).
- Doctor check reference (every check with what it detects and how to fix).
- API reference (`cargo doc` output for `ai-ide-hub-sdk` plus TypeScript types for the React side).
- Security model (threat model, mitigations, out-of-scope).

## 11. Token optimizer

### 11.1 Placement

`runtime::optimizer` intercepts at four chokepoints:

| Chokepoint | What it sees | What it can compress |
|---|---|---|
| MCP tool responses | Output of every MCP tool call | Truncate, summarize, paginate, dedupe |
| Skill load | `SKILL.md` + scripts + resources at injection | Apply Progressive Disclosure |
| Prompt packs | Slash-command output before model | Strip boilerplate, dedupe, abbreviate |
| Context bundles | Files fed into AGENTS.md/CLAUDE.md scope | Extract relevant ranges instead of full files |

Each chokepoint is opt-in independently; all share the same global aggressiveness setting.

### 11.2 Strategies

| Strategy | Approach | Typical savings | Default |
|---|---|---|---|
| Lossless | Dedupe, whitespace normalization, comment stripping | 15-30% | ON |
| Structural | Section pruning by relevance scoring; pagination; Progressive Disclosure | 30-60% | OFF (opt-in per asset) |
| Compressive | LLMLingua-2-style coarse-to-fine via small local or remote model | 50-80% | OFF (explicit enable + warning) |

Each strategy is a Rust trait impl. Custom strategies plug in via the SDK (§7.2).

### 11.3 Aggressiveness slider

Settings → Token Optimizer:
- ON/OFF toggle.
- 0-100% aggressiveness slider that composes which strategies activate. 0 = none. 30 = lossless only. 60 = + structural. 80 = + compressive.
- Visible "currently active strategies at this level" list.
- Visible "last 7 days saved tokens (~$N at Opus pricing)" counter.
- Visible "eval score impact: -X.X%" measured against the user's actual workload.
- Per-asset overrides: each asset can declare `optimizer_max_level: lossless | structural | compressive` in its manifest. Global slider can never exceed the asset's declared cap.

### 11.4 Eval-coupled trade-off display

Every aggressiveness change triggers an eval delta run for installed assets that have datasets. The UI surfaces score impact in real numbers, not abstract percentages. If a setting hurts a critical skill, a banner suggests a per-asset override before further dialing.

### 11.5 Telemetry

`optimization_applied { strategy, before_tokens, after_tokens, asset_id, request_hash }` events drive:

- The savings counter.
- Per-strategy savings breakdowns in Control Plane.
- Auto-improvement candidate selection — score regressions after optimizer engages flag the affected asset for human review.

## 12. Acceptance criteria for V1

V1 is shippable when **all** of the following hold:

1. `hub` desktop app installs cleanly on Windows, macOS (Intel + Apple Silicon), and Linux (`.deb`, `.AppImage`, `.rpm`).
2. First-launch onboarding completes for a fresh user in under 90 seconds end-to-end.
3. All 250+ seed assets are searchable, sortable, and installable on at least one supported IDE; install-path verification tests pass for every (asset, IDE, platform) triple in CI.
4. All 10 IDE adapters detect and install in CI integration tests.
5. MCP runtime spawns and supervises Composio, Firecrawl, Playwright, E2B, GitHub, and Figma simultaneously; unified `localhost:7474/mcp` endpoint responds correctly to MCP protocol.
6. Composio OAuth flow completes end-to-end and writes a token to keychain; subsequent runs reuse without re-auth.
7. Skill Creator v2 (embedded mode) produces a valid asset that registers and runs.
8. Doctor produces structured diagnoses for at least 30 built-in checks; auto-fix executes correctly for each fix it offers.
9. Auto-improvement loop runs end-to-end on at least one asset: eval → candidate → sandbox → human approval → version bump.
10. In-app documentation renders all `docs/` MDX; Cmd/Ctrl+K palette finds documents, assets, and commands.
11. Plugin SDK published to `crates.io` at `0.1.0`; five sample extensions build, install, and run.
12. Token optimizer measurably reduces tokens on at least one MCP tool response and one skill load; aggressiveness slider impacts evals as advertised.
13. CLI (`hub` binary) supports `install`, `uninstall`, `list`, `doctor`, `mcp`, `evals`, `extensions` subcommands with `--json` output for scripting.
14. Audit log records all required event types; export-to-JSON works.
15. Telemetry stays local-only by default; opt-in upload (V2 feature) is disabled in V1 binaries.

## 13. Open questions and risks

### 13.1 Open questions

- **Plugin SDK stability commitment.** Ship as `0.1.0` with experimental warnings; `1.0` after the hub team has authored at least three of its own extensions and confirmed the design. Concrete graduation criteria need to be written down before V1 ships.
- **Eval dataset curation.** 250+ seed skills × at least 5-10 fixture examples each is roughly 1500-2500 hand-curated examples. V1 prioritizes the 20-skill starter bundle and 6 V1 MCP servers; the rest come from telemetry-driven crowdsourcing post-V1.
- **Compressive optimizer model choice.** LLMLingua-2 requires a small local model. Local model selection (Phi-3-mini? Llama-3.2-1B?) and runtime (`candle`? `mistral.rs`? remote API only?) is a TBD that needs a Phase 2 design spike.
- **Extension dylib trust UX.** "Allow this dylib to load?" prompts are easy to dismiss without thinking. Need to design the friction carefully so it's neither annoying nor easily bypassed.
- **Marketplace API rate limits.** GitHub's API limits will throttle catalog updates if we crawl naively. Need to design caching and incremental updates carefully.

### 13.2 Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| MCP runtime is more complex than estimated | Medium | High | Reference `mcp-cli` crate and the official MCP SDKs; start integration-testing in week 2 |
| 10 IDE adapters is too much surface for V1 | Medium | Medium | Each adapter is a plain trait impl; ship with stubs that say "coming soon" if a tool target slips, rather than blocking V1 |
| Plugin SDK design proves wrong after release | Medium | High | Keep at `0.x` for V1; build three internal extensions before promising stability |
| Auto-improvement evals are noisier than expected | High | Medium | Mandatory human-approval gate is the safety net; the loop is opt-in per asset |
| Tauri 2 breaking changes during build | Low | Medium | Pin to a Tauri 2 minor version; track upstream changelogs |
| Single-developer velocity insufficient for 18-22 weeks | Medium | High | Phase planning must be honest about what slips first; auto-improvement is the natural first deferral |

### 13.3 Out of scope (explicit, to prevent scope creep)

- Cloud sync, team workspaces, hosted backend (V2).
- Mobile clients (V3 if at all).
- Integrated AI chat for testing skills (Skills-Manager's roadmap, not ours).
- Replacing any IDE's own UI.
- Becoming a model gateway / API router.

## 14. Glossary

- **Adapter** — Rust impl of `IdeAdapter` for a specific IDE (Claude Code, Cursor, etc.).
- **Asset** — anything cataloged: skill, MCP server, agent, prompt pack, IDE rule, webhook template, script, policy pack, AGENTS.md, extension.
- **Composio** — managed OAuth platform for 250+ enterprise services. Used as a single consent layer.
- **Doctor** — the diagnostic engine and its CLI/UI surfaces.
- **E2B** — secure cloud microVM service for sandboxed code execution.
- **Eval harness** — reusable evaluation engine; pluggable per asset kind.
- **Hub** — this app.
- **IDE target** — one of the 10 AI dev tools the hub installs assets into.
- **MCP** — Model Context Protocol; the de facto standard for connecting LLMs to tools.
- **Progressive Disclosure** — Anthropic's three-stage skill loading pattern (metadata → instructions → resources).
- **SKILL.md** — the de facto manifest format for portable skills across Claude Code, VS Code/Copilot, Codex, and Gemini-compatible tools.
- **Token optimizer** — runtime subsystem that reduces tokens fed to LLMs at four chokepoints, configurable by aggressiveness.
- **Trust tier** — `verified` / `community` / `experimental` labels surfaced in the Catalog UI.
- **Workspace** (V2) — shared registry scope; not present in V1, but every table column ready.

## 15. References

This spec synthesizes four reference documents at `L:/Projects/Skills App/Docs/`:

1. *AI IDE Asset Hub: System Design and Strategy Report* — strategic foundation, 5-vulnerability security model, ranked recommendations.
2. *AI IDE Skills, Plugins, MCPs, APIs, Webhooks, Agents, and Tooling Research Report* — recommended architecture (5-layer), best-of-best curated catalog, n8n/LangGraph/OpenRouter recommendations.
3. *ai-ide-hub-plan.html* — design tokens, color system, Cabinet Grotesk + Satoshi typography, four-phase roadmap, asset taxonomy.
4. *Complete Skills Installation List for AI IDE Hub* — 250+ curated seed assets across 16 categories with per-IDE compatibility, install paths, and source attribution.

Plus the user's explicit V1 inclusion list: Composio, Firecrawl, Playwright, E2B, GitHub, Figma MCPs; obra/superpowers, frontend-design, test-driven-development, find-docs skills; Cursor, Windsurf, Cline, RooCode IDE targets; ai-ready, awesome-cursorrules, antigravity-workflows, codex-plugin-scanner integrations.
