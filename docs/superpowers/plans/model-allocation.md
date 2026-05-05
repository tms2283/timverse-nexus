---
title: AI IDE Hub — Model Allocation Reference
version: 1.0
date: 2026-05-04
author: tmsch <schmoyertm@gmail.com>
purpose: >
  Per-task model and thinking-tier recommendations for use when writing and
  executing the V1 build plan. Each row in the build plan should carry a
  `<!-- model: <tier> -->` annotation drawn from this document.
---

# AI IDE Hub — Model Allocation Reference

## 1. Tier Definitions

Six tiers ordered from highest to lowest capability/cost. Pick the **lowest tier that preserves correctness** for a given task.

| Tier | Model | Thinking budget | Use when |
|---|---|---|---|
| `opus-max` | Claude Opus 4.7 | ~32 k tokens | Security boundaries, irreversible API contracts, novel design with no spec precedent, silent-failure risk |
| `opus-med` | Claude Opus 4.7 | ~12 k tokens | Multi-component architecture with non-obvious interactions, judgment calls the spec leaves open, data-loss risk |
| `opus-low` | Claude Opus 4.7 | ~4 k tokens | Well-specified but implementation requires Opus reasoning quality (cross-file, subtle correctness, forward-compat) |
| `sonnet-high` | Claude Sonnet 4.6 | ~12 k tokens | Complex standard implementation: multi-file coordination, moderate edge cases, well-specified |
| `sonnet-med` | Claude Sonnet 4.6 | ~4 k tokens | Routine implementation: single subsystem, clear spec guidance, predictable edge cases |
| `sonnet-low` | Claude Sonnet 4.6 | ~1 k tokens | Mechanical / boilerplate: scaffolding, data entry, single-file, near-zero judgment required |

### Decision criteria (in priority order)

1. **Irreversibility** — changes to DB schema, public trait surfaces, `HubError` variants, or MCP config formats are hard to undo. → Push up at least one tier.
2. **Security criticality** — code that handles secrets, keychain access, symlink traversal, WASM sandbox capabilities. → `opus-max` minimum.
3. **Cross-cutting impact** — code that N other tasks depend on (trait definitions, migrations, IPC layer). → One tier higher than the task's standalone complexity warrants.
4. **Ambiguity** — if the spec under-specifies a decision, the agent must make a judgment call. → One tier higher.
5. **Silent-failure surface** — failure modes that won't surface in CI but will hit users in prod (e.g., partial credential injection, broken symlink that IDE silently ignores). → `opus-med` minimum.

---

## 2. Component Allocation Table

Rows are ordered by recommended build sequence (foundations → security → architecture → implementation → UI).

### 2.1 Project Foundations

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| Cargo workspace scaffold (Cargo.toml, workspace structure, crate stubs) | §4.2 | `sonnet-med` | Mechanical, but must match the 6-crate layout exactly — one wrong path breaks all subsequent tasks |
| Tauri 2 config (`tauri.conf.json`, `package.json`, Vite/React setup) | §4.2 | `sonnet-med` | Tauri 2 config has non-obvious fields but is well-documented |
| Initial SQLite migrations (`src-tauri/crates/registry/migrations/`) | §5.3 | `opus-med` | Schema is the foundation every crate depends on. SQLite dialect gotchas (NULL uniqueness, TEXT affinity, no `RETURNING` pre-3.35). Wrong migration ordering breaks all subsequent registry work. `mcp_servers`/`mcp_events` comment notes essential. |
| `HubError` enum (`shared/src/error.rs`) | §4.4 | `opus-med` | API contract for every command. `#[non_exhaustive]`, V2 stubs, `serde::Serialize` for Tauri IPC, `#[from]` impls. Getting this wrong means every error handler in the app is wrong. Not security-critical but highly irreversible. |
| Feature flag system (`useFeature()` React hook + Cargo features + `config.toml`) | §8.3 | `sonnet-low` | Well-specified; simple boolean checks on both sides of the IPC boundary |
| Audit log write helper (`governance::audit`) | §12.3 | `sonnet-low` | Single-responsibility INSERT; called everywhere but implementation is trivial |
| Blob store (`registry::blobs`) | §5.3 | `sonnet-med` | Content-addressed SHA-256 storage + GC background task; well-specified but cross-cutting |

### 2.2 Security-Critical Subsystems

These tasks carry `opus-max` because a bug here is permanent and may not surface in testing.

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| Keychain integration (`governance::secrets`) | §6.7 | `opus-max` | Platform-specific `keyring` crate; three OS backends. **No secret values ever hit disk or SQLite.** `__global__` NULL sentinel. Per-asset scoping enforced at process boundary. Silent credential leak is catastrophic. |
| Symlink traversal prevention (in `adapters::symlink`) | §6.2, §12.2 | `opus-max` | `"symlink validation rejects paths escaping the configured skills directory"` (§12.2). Path canonicalization on Windows (symlinks need dev mode), symlink loop detection. Getting this wrong is a filesystem traversal vulnerability. |
| Composio OAuth flow and token rotation | §6.6.5 | `opus-max` | OAuth callback HTTP listener, auth-code exchange, token written to keychain only, mass MCP config re-write on rotation. Token must never land in a config file without the user's explicit intent. Failure modes: token in wrong keychain slot, partial rotation leaves stale secrets. |
| WASM extension sandbox (wasmtime capability restrictions) | §8.1 | `opus-med` | Capability policy: extensions get no filesystem or network access beyond declared permissions. `ed25519` manifest signature verification before load. Incorrect capability grant = sandbox escape. Well-specified but wasmtime API subtleties warrant Opus. |
| Supply-chain scan integration (`codex-plugin-scanner` on every install) | §12.2 | `sonnet-high` | Invoking the scanner + surfacing results + warning UI; not implementing the scanner itself. Well-specified hook points. |

### 2.3 Core Architecture

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| `IdeAdapter` trait + `McpTransport` enum (`adapters/src/lib.rs`) | §6.1 | `opus-med` | Trait surface used by 4 V1 impls and 6 V1.1 impls. `McpTransport` forward-compat (Stdio V1, Http/Sse V2 stubs). `Send + Sync` requirements for Tokio dispatch. Getting the trait wrong breaks all downstream adapter impls. |
| Tauri command layer (`src-tauri/src/main.rs` command handlers) | §4.3 | `sonnet-high` | IPC boundary: input validation, permission checks, audit trail on every command. Many commands, each mechanically similar, but the security gate must be correct on all of them. |
| Conflict resolution engine (`registry::conflicts`) | §6.3 | `opus-med` | Three conflict classes × multiple resolution options. `install_conflicts` table interactions. Edge case: same-source + different content hash → version conflict not ID collision. Resolution state machine must be correct or users silently lose assets. |
| Install strategy: symlink-first with fallback (`adapters::install`) | §6.2 | `opus-low` | Well-specified state machine but cross-platform (Windows dev mode, macOS APFS, Linux ext4/overlayfs). `installation.install_strategy` must be written correctly for Doctor drift remediation to work. |
| MCP config write pipeline (`adapters::<ide>::mcp`) | §6.6.2 | `opus-med` | 4 IDE formats, atomic write-temp-rename, keychain read at write time, credential injection without values on disk, conflict detection, audit logging. Multi-step with per-format branching. Forward compat: `McpTransport` stub variants must survive. |
| Doctor engine trait + framework (`runtime::doctor`) | §9.1 | `opus-low` | `HealthCheck` trait, `Diagnosis`, `Remediation`, dry-run-before-destructive-autofix pipeline, audit trail. Well-specified trait but the dry-run → confirm → execute → log state machine has subtle correctness requirements. |
| Auto-update + rollback state machine (`updater/`) | §14.1–§14.4 | `opus-med` | Blob store backup before every module update; rollback pointer in `module_updates`; post-update Doctor smoke suite; blob GC interacts with rollback retention. Wrong state transitions can lose user data irreversibly. |
| `IdeAdapter` detection + parallel autodetect (`adapters::detection`) | §6.4 | `sonnet-med` | `detect_all()` over Tokio; per-IDE path probing; 60s cache. Well-specified negative-result format. |

### 2.4 IDE Adapter Implementations

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| Claude Code adapter (`adapters::claude_code`) | §6.1, §6.6.1 | `sonnet-high` | Most familiar target; JSON MCP config; SKILL.md format native. Cross-platform path handling (~/.claude on Win/macOS/Linux). MCP config format needs care. |
| VS Code Copilot adapter (`adapters::vscode_copilot`) | §6.1, §6.6.1 | `sonnet-high` | Workspace vs. user config precedence; JSON format. Both MCP and skill (copilot-instructions.md) paths differ by context. |
| Codex adapter (`adapters::codex`) | §6.1, §6.6.1 | `sonnet-high` | TOML config format for MCP; plugin manifest JSON for skills. Two format parsers needed. |
| Antigravity adapter (`adapters::antigravity`) | §6.1 | `sonnet-med` | Ships as a documented stub in V1 (per spec §6.1 Antigravity note). Stub is simple; annotate with `// V2:` markers and a clear user-facing fallback message. |
| Cross-IDE format translation (`adapters::compatibility`) | §7.4 | `sonnet-high` | SKILL.md → 3 target formats; capability matrix check in `compatibility_matrix.toml`; partial-compat badge logic. Multiple format transformations with edge cases but all are well-specified. |

### 2.5 Registry and Catalog

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| Asset CRUD + search/sort/filter (`registry::catalog`) | §5.3 | `sonnet-med` | sqlx queries; full-text search; content hash; trust tier; `source` field. Well-specified schema. |
| Install / uninstall orchestration (`registry::install`) | §3.2 | `sonnet-high` | Ties together IdeAdapter, conflict check, blob store, `installations` table, audit log. More coordination than complexity; well-specified sequence. |
| Install-path verification test runner (`tests/install-paths/`) | §6.5 | `sonnet-med` | JSON-driven; tier dispatch logic; CI integration. Mostly mechanical. |
| Seed asset manifests (50 priority `asset.yaml` files) | §3.2 | `sonnet-low` | Data entry from known sources (superpowers, firecrawl, playwright, etc.). YAML authoring to schema. |

### 2.6 Install from URL / GitHub

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| URL import pipeline (`registry::url_import`) | §6.8 | `opus-low` | Multi-step: git clone/HTTP fetch → schema validation → security scan → register → install offer. Several error states. The spec is detailed but `--depth 1` git clone, gist handling, and path-traversal safety in cloned content all warrant Opus reasoning. |

### 2.7 Skill Management

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| Manual editing in Workbench (Monaco + frontmatter validator + diff) | §7.1 | `sonnet-med` | Monaco editor integration; frontmatter schema validation; diff against catalog version; well-specified. |
| Copy Skill + Import from Clipboard | §7.2 | `sonnet-med` | Clipboard API; frontmatter parse; diff presentation; re-install offer. Well-specified round-trip. |
| Skill Creator v2 (Companion + Custom modes) | §7.3 | `sonnet-med` | Monaco pre-populated with format templates; compatibility checker inline; no filesystem watcher in V1. |

### 2.8 Token Optimizer

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| Lossless strategy implementation | §13 | `sonnet-med` | Dedupe, whitespace normalization, comment stripping. Pure string manipulation; straightforward. |
| Optimizer chokepoint hookup (skill load, prompt pack, context bundles) | §13.1 | `sonnet-high` | Intercepting at 3 V1 chokepoints requires understanding the data flow through IdeAdapter and the skill loading pipeline. MCP response chokepoint is deliberately absent (V2 only). |
| Aggressiveness slider + per-asset override | §13.3 | `sonnet-low` | Settings UI + config persistence + manifest cap check. Well-specified. |

### 2.9 Doctor Checks and Auto-Fixes

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| 30+ Doctor check implementations (IDE, MCP-config, Secrets, FS, Network categories) | §9.2 | `sonnet-high` | Each check follows the `HealthCheck` trait; collectively they cover a lot of surface. MCP-config checks require understanding §6.6 internals. Network checks need rate-limit awareness. |
| Auto-fix implementations (re-symlink, drift resolver, Composio re-auth, chmod, etc.) | §9.3 | `sonnet-high` | Each fix needs dry-run + confirm + audit trail. The drift resolver (diff installed vs. catalog) is the most complex. **Note:** "Restart McpHost" and "Kill orphaned MCP child processes" in §9.3 are V2 auto-fixes (no supervisor in V1) — skip these and add `// V2:` markers. |
| Doctor background worker (30-min scan, tray notification, immediate MCP crash alerts) | §9.4 | `sonnet-med` | Tokio interval task; tray integration via Tauri. Well-specified. |
| Per-IDE health badges on Catalog filter chips | §12.1 | `sonnet-med` | React component reading Doctor state; color-coded; live. |

### 2.10 React Frontend

All frontend tasks assume Tailwind v4 + Radix UI primitives. Visual polish (palette, typography) is deferred to the `ui-ux-pro-max` design phase — these tasks implement *structure and behavior*, not final design.

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| Catalog screen (search + filter chips + card grid + detail pane) | §12.1 | `sonnet-high` | Most complex V1 screen: URL-import inline, per-IDE health badges, many sort/filter options, detail pane with install controls. Requires careful React component decomposition. |
| "Installed Where" matrix view (assets × IDEs grid) | §12.1 | `sonnet-high` | Grid with real-time `installations` state; color-coded cells; click-to-install/repair. Non-trivial data binding. |
| Workbench screen (Monaco split-pane + Skill Creator wizard) | §12.1 | `sonnet-high` | Monaco integration; split-pane; file tree; frontmatter validator; diff view. Many moving parts, all well-specified. |
| Control Plane tabs (Doctor tree, MCP tab, Updates tab) | §12.1 | `sonnet-high` | Structured severity tree; MCP config display (no process controls in V1); module update list. |
| Onboarding wizard (5-step first-run) | §12.1 | `sonnet-med` | Multi-step wizard; IDE detection; Composio optional; migration optional. Well-specified flow. |
| Settings screen (theme, optimizer, IDE config, secrets, audit export, ZIP export) | §12.1 | `sonnet-med` | Form-based settings; state persistence to `config.toml`; Export button. |
| Light/dark mode + theming tokens | §12.1 | `sonnet-low` | CSS custom properties setup; OS preference detection; Settings toggle. Design deferred to `ui-ux-pro-max`. |
| Command Palette (`Cmd/Ctrl+K`) | §12.1 | `sonnet-med` | Fuzzy search over docs + catalog + commands; well-established pattern. |

### 2.11 Auto-Update System

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| App binary auto-update (Tauri updater plugin) | §14.1 | `sonnet-med` | Tauri updater plugin wiring; post-update Doctor smoke suite on first launch; rollback button. Plugin handles the heavy lifting. |
| Module update scheduler (Tokio background tasks, `module_updates` table) | §14.3 | `sonnet-med` | Per-module strategy dispatch; sequential updates; rollback pointer writes. Well-specified. |
| Export/Backup as ZIP | §14.5 | `sonnet-med` | Filesystem traversal; SQLite `.backup()`; IDE config snapshots; keychain key index (no values). Well-specified; no security exposure if implemented correctly (no secret values). |

### 2.12 Skills-Manager Migration Wizard

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| Migration wizard (detection, schema probe, directory fallback, deconflict) | §15 | `sonnet-high` | Directory scan + closed-format schema probe (unknown structure); manifest scaffolding for imported items; skill ID deconflict. The unknown-format fallback and "Adopt" flow make this more complex than it appears. |

### 2.13 CLI (`hub` binary)

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| CLI subcommands (install/uninstall/list/doctor/mcp/evals/extensions/import/export) | §3.2 | `sonnet-med` | Command-line bindings to existing backend; `--json` output; clap/structopt. Mostly mechanical wiring. |

### 2.14 In-App Documentation

| Component | Spec ref | Tier | Rationale |
|---|---|---|---|
| MDX bundling (`include_dir!`) + in-app renderer | §9.5 | `sonnet-low` | Mechanical; the docs content is authored separately. |
| MDX doc pages content (getting-started, subsystems, troubleshooting) | §9.5 | `sonnet-med` | Writing accurate technical documentation for the implemented subsystems; needs to match actual behavior. |

---

## 3. Aggregate Summary

| Tier | Count | Example tasks |
|---|---|---|
| `opus-max` | 3 | Keychain/secrets, symlink traversal, Composio OAuth |
| `opus-med` | 6 | DB migrations, HubError enum, IdeAdapter trait, MCP write pipeline, conflict resolution, auto-update rollback |
| `opus-low` | 3 | Doctor engine trait, symlink-first install, URL import pipeline |
| `sonnet-high` | 10 | Adapter impls (Claude/VSCode/Codex), cross-IDE compat, Catalog/Workbench/Control Plane screens, Doctor checks |
| `sonnet-med` | 17 | Asset CRUD, CLI, onboarding, optimizer chokepoints, module update scheduler, Skills-Manager migration, ZIP export, etc. |
| `sonnet-low` | 6 | Feature flags, audit log helper, seed manifests, aggressiveness slider, theming tokens, MDX bundling |

**Cost guidance:** the `opus-max` and `opus-med` tasks are ~12 tasks out of ~45 total. The rest run on Sonnet 4.6. Budget Opus time heavily on the first 2-3 weeks (foundations + security layer). Once the `IdeAdapter` trait and DB migrations are stable, the ratio shifts overwhelmingly to Sonnet.

---

## 4. Forced Sequential Order (dependency-locked tasks)

These tasks must complete before any task that depends on them. Model tier is irrelevant to the sequencing but listed for completeness.

```
1. DB migrations                (opus-med)   ← all registry tasks depend on this
2. HubError enum                (opus-med)   ← all Tauri commands depend on this
3. IdeAdapter trait             (opus-med)   ← all adapter impls depend on this
4. Keychain / secrets layer     (opus-max)   ← MCP write pipeline + Composio depend on this
5. Symlink traversal prevention (opus-max)   ← all install tasks depend on this
6. Conflict resolution engine   (opus-med)   ← install orchestration depends on this
7. Blob store                   (sonnet-med) ← update rollback + eval_runs depend on this
8. IdeAdapter impls (×4)        (sonnet-high)← everything that installs assets depends on these
9. Doctor engine trait          (opus-low)   ← all Doctor checks depend on this
10. Tauri command layer         (sonnet-high)← frontend depends on this
```

---

## 5. Tasks That Need a Spec Note Read Before Coding

The following tasks contain spec constraints that a subagent is likely to miss if it only gets the task description without the relevant spec excerpt:

| Task | Must-read spec section | Why |
|---|---|---|
| DB migrations | §5.3 Note on SQLite dialect | No `RETURNING`, no window functions pre-3.25, `TEXT NOT NULL` not enforced by SQLite |
| MCP write pipeline | §6.6.2 last paragraph on write-time secret injection | Explains *why* secrets land in config (no runtime interceptor in V1) — critical for understanding the security trade-off |
| Symlink install | §6.2 Windows symlink note | Windows requires developer mode or elevated; copy fallback must be automatic |
| Doctor auto-fixes | §9.3 "Restart McpHost" + "Kill orphaned processes" | These are V2 auto-fixes. A subagent reading §9.3 will try to implement them. They need `// V2:` markers, not implementations. |
| Antigravity adapter | §6.1 Antigravity note | Ships as stub if API is unconfirmed. Don't block V1 trying to reverse-engineer the format. |
| Token optimizer chokepoints | §13.1 table | MCP tool response chokepoint is V2 only (no supervisor). Subagent may try to hook in. It should not. |
| `HubError` enum | §4.4 V2 stub variants | `McpSupervisorError`, `EvalHarnessError`, `CloudSyncError` must be present as stubs even though their subsystems don't ship in V1. |

---

## 6. How to Use This Document in the Build Plan

When the `superpowers:writing-plans` skill generates the build plan, each task block should carry:

```markdown
### Task: Implement keychain integration

<!-- model: opus-max -->
<!-- spec: §6.7, §12.2 -->
<!-- depends-on: DB migrations, HubError enum -->

[task description...]
```

The `model:` annotation tells `superpowers:executing-plans` (or the subagent dispatcher) which model and thinking level to use when delegating this task to a subagent.
