# AI IDE Hub V1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the AI IDE Hub V1 — a Tauri 2 + React 19 + Rust desktop app that installs, configures, and manages AI development assets (skills, MCP servers, prompt packs) across Claude Code, Codex, Antigravity, and VS Code Copilot.

**Architecture:** Tauri 2 shell; 6-crate Rust backend (`shared`, `registry`, `adapters`, `runtime`, `governance`, `updater`) exposes `#[tauri::command]` endpoints; React 19 + Tailwind v4 + Radix UI frontend consumes only those commands. SQLite (sqlx 0.7) for local state; OS keychain (`keyring` crate) for all secrets; content-addressed blob store on disk for large files.

**Tech Stack:** Rust 1.78+, Tauri 2, React 19, TypeScript 5, Vite 5, Tailwind v4, Radix UI, Monaco Editor (`@monaco-editor/react`), sqlx 0.7 + SQLite, keyring 2, tokio 1, wasmtime 14, zip 0.6, git2 0.18, sha2 0.10.

---

## Pre-flight: what every subagent MUST read before starting any task

1. **Spec:** `docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md` — source of truth.
2. **Model allocation:** `docs/superpowers/plans/model-allocation.md` — §5 lists 7 spec sections that specific tasks require reading.
3. **V2 marker convention (§21.1):** when you see `// V2: …` in this plan, write that exact comment in code. Do **not** implement V2 features.
4. **Antigravity ships as a documented stub** — do not block V1 on it.
5. **`mcp_events` table stays empty in V1** — declared but never populated.
6. **No eval harness execution in V1** — the trait compiles; no impl runs.
7. **No structural/compressive optimizer in V1** — lossless strategy only.

---

## File Structure

```
ai-ide-hub/
├── Cargo.toml                                    workspace manifest
├── package.json
├── vite.config.ts
├── tsconfig.json
├── index.html
├── src/                                          React 19 frontend
│   ├── main.tsx
│   ├── App.tsx
│   ├── routes/
│   │   ├── catalog/
│   │   │   ├── Catalog.tsx
│   │   │   ├── CatalogCard.tsx
│   │   │   ├── FilterChips.tsx
│   │   │   ├── DetailPane.tsx
│   │   │   └── hooks/useAssets.ts
│   │   ├── workbench/
│   │   │   ├── Workbench.tsx
│   │   │   ├── FileTree.tsx
│   │   │   ├── SkillEditor.tsx
│   │   │   └── hooks/useAssetEdit.ts
│   │   ├── control-plane/
│   │   │   ├── ControlPlane.tsx
│   │   │   ├── DoctorTab.tsx
│   │   │   ├── MatrixTab.tsx
│   │   │   ├── McpTab.tsx
│   │   │   └── UpdatesTab.tsx
│   │   ├── settings/Settings.tsx
│   │   └── onboarding/Onboarding.tsx
│   ├── components/
│   │   ├── HealthBadge.tsx
│   │   ├── TrustBadge.tsx
│   │   ├── CommandPalette.tsx
│   │   └── ThemeProvider.tsx
│   ├── hooks/
│   │   ├── useFeature.ts
│   │   └── useUpdateStatus.ts
│   └── lib/
│       └── invoke.ts                             tauri.invoke typed wrappers
├── src-tauri/
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   ├── capabilities/default.json
│   └── src/
│       ├── main.rs                               Tauri entrypoint + command handlers
│       ├── commands/
│       │   ├── assets.rs
│       │   ├── install.rs
│       │   ├── mcp.rs
│       │   ├── doctor.rs
│       │   ├── secrets.rs
│       │   ├── update.rs
│       │   └── export.rs
│       └── state.rs                              AppState (DB pool, config)
├── src-tauri/crates/
│   ├── shared/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── error.rs                          HubError enum
│   │       ├── types.rs                          Asset, Installation, McpServerEntry, …
│   │       └── manifest.rs                       AssetManifest serde + validation
│   ├── registry/
│   │   ├── Cargo.toml
│   │   ├── migrations/
│   │   │   └── 0001_initial.sql
│   │   └── src/
│   │       ├── lib.rs                            db_pool() constructor
│   │       ├── catalog.rs                        asset CRUD + full-text search
│   │       ├── install.rs                        installations table helpers
│   │       ├── conflicts.rs                      conflict detection + resolution
│   │       ├── blobs.rs                          content-addressed blob store
│   │       ├── audit.rs                          audit_log writes
│   │       ├── mcp_registry.rs                   mcp_servers / mcp_server_targets
│   │       └── updates.rs                        module_updates table
│   ├── adapters/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs                            IdeAdapter trait + all pub types
│   │       ├── detection.rs                      detect_all() parallel autodetect
│   │       ├── install.rs                        symlink-first + safe_symlink()
│   │       ├── compatibility.rs                  cross-IDE format translation
│   │       ├── compatibility_matrix.toml
│   │       ├── claude_code.rs
│   │       ├── vscode_copilot.rs
│   │       ├── codex.rs
│   │       └── antigravity.rs                    stub
│   ├── runtime/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── optimizer.rs                      OptimizerStrategy trait + lossless impl
│   │       ├── optimizer_hooks.rs                3 V1 chokepoints
│   │       └── eval.rs                           EvalHarness trait (schema only, no impls)
│   ├── governance/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── secrets.rs                        keychain integration
│   │       ├── composio.rs                       OAuth flow
│   │       ├── doctor.rs                         HealthCheck trait + Doctor engine
│   │       ├── checks/
│   │       │   ├── mod.rs
│   │       │   ├── ide.rs
│   │       │   ├── mcp_config.rs
│   │       │   ├── secrets.rs
│   │       │   ├── filesystem.rs
│   │       │   └── network.rs
│   │       └── fixes.rs                          AutoFix implementations
│   ├── updater/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── app_update.rs                     Tauri updater plugin integration
│   │       ├── module_scheduler.rs               per-module update scheduling
│   │       └── zip_export.rs                     Export/Backup as ZIP
│   └── sdk/
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs
│           └── wasm_loader.rs                    wasmtime extension loading
├── tests/
│   ├── install-paths/smoke/                      JSON test cases (smoke tier)
│   └── integration/
│       └── install_roundtrip.rs
├── cli/
│   ├── Cargo.toml
│   └── src/main.rs
└── assets/seeds/                                 50 priority asset.yaml files
    ├── skills/
    ├── mcp-servers/
    └── prompt-packs/
```

---

## Phase 1 — Foundations

### Task 1: Cargo Workspace Scaffold
<!-- model: sonnet-med -->
<!-- spec: §4.2 -->

**Files:**
- Create: `Cargo.toml`
- Create: `src-tauri/Cargo.toml`
- Create: `src-tauri/crates/shared/Cargo.toml`
- Create: `src-tauri/crates/registry/Cargo.toml`
- Create: `src-tauri/crates/adapters/Cargo.toml`
- Create: `src-tauri/crates/runtime/Cargo.toml`
- Create: `src-tauri/crates/governance/Cargo.toml`
- Create: `src-tauri/crates/updater/Cargo.toml`
- Create: `src-tauri/crates/sdk/Cargo.toml`
- Create: `cli/Cargo.toml`

- [ ] **Step 1: Create workspace Cargo.toml**

```toml
# Cargo.toml
[workspace]
resolver = "2"
members = [
    "src-tauri",
    "src-tauri/crates/shared",
    "src-tauri/crates/registry",
    "src-tauri/crates/adapters",
    "src-tauri/crates/runtime",
    "src-tauri/crates/governance",
    "src-tauri/crates/updater",
    "src-tauri/crates/sdk",
    "cli",
]

[workspace.dependencies]
serde       = { version = "1", features = ["derive"] }
serde_json  = "1"
thiserror   = "1"
tokio       = { version = "1", features = ["full"] }
sqlx        = { version = "0.7", features = ["sqlite", "runtime-tokio-native-tls", "migrate"] }
keyring     = "2"
sha2        = "0.10"
hex         = "0.4"
zip         = "0.6"
toml        = "0.8"
tracing     = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter"] }
tempfile    = "3"
```

- [ ] **Step 2: Create crate Cargo.tomls**

```toml
# src-tauri/crates/shared/Cargo.toml
[package]
name    = "shared"
version = "0.1.0"
edition = "2021"

[dependencies]
serde       = { workspace = true }
serde_json  = { workspace = true }
thiserror   = { workspace = true }
sqlx        = { workspace = true }
```

```toml
# src-tauri/crates/registry/Cargo.toml
[package]
name    = "registry"
version = "0.1.0"
edition = "2021"

[dependencies]
shared      = { path = "../shared" }
serde       = { workspace = true }
serde_json  = { workspace = true }
sqlx        = { workspace = true }
tokio       = { workspace = true }
sha2        = { workspace = true }
hex         = { workspace = true }
zip         = { workspace = true }
thiserror   = { workspace = true }
tracing     = { workspace = true }

[dev-dependencies]
tempfile    = { workspace = true }
```

```toml
# src-tauri/crates/adapters/Cargo.toml
[package]
name    = "adapters"
version = "0.1.0"
edition = "2021"

[dependencies]
shared      = { path = "../shared" }
registry    = { path = "../registry" }
serde       = { workspace = true }
serde_json  = { workspace = true }
toml        = { workspace = true }
tokio       = { workspace = true }
thiserror   = { workspace = true }
tracing     = { workspace = true }
```

```toml
# src-tauri/crates/governance/Cargo.toml
[package]
name    = "governance"
version = "0.1.0"
edition = "2021"

[dependencies]
shared      = { path = "../shared" }
registry    = { path = "../registry" }
adapters    = { path = "../adapters" }
keyring     = { workspace = true }
serde       = { workspace = true }
serde_json  = { workspace = true }
tokio       = { workspace = true }
thiserror   = { workspace = true }
tracing     = { workspace = true }
```

```toml
# src-tauri/crates/runtime/Cargo.toml
[package]
name    = "runtime"
version = "0.1.0"
edition = "2021"

[dependencies]
shared      = { path = "../shared" }
serde       = { workspace = true }
thiserror   = { workspace = true }
tokio       = { workspace = true }
```

```toml
# src-tauri/crates/updater/Cargo.toml
[package]
name    = "updater"
version = "0.1.0"
edition = "2021"

[dependencies]
shared      = { path = "../shared" }
registry    = { path = "../registry" }
governance  = { path = "../governance" }
zip         = { workspace = true }
tokio       = { workspace = true }
thiserror   = { workspace = true }
tracing     = { workspace = true }
```

```toml
# src-tauri/crates/sdk/Cargo.toml
[package]
name    = "ai-ide-hub-sdk"
version = "0.1.0"
edition = "2021"
# V2: publish to crates.io after 3+ internal extensions validate the interface
# See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.10.6

[dependencies]
shared      = { path = "../shared" }
wasmtime    = "14"
serde       = { workspace = true }
thiserror   = { workspace = true }
```

```toml
# cli/Cargo.toml
[package]
name    = "hub"
version = "0.1.0"
edition = "2021"

[dependencies]
shared      = { path = "../src-tauri/crates/shared" }
registry    = { path = "../src-tauri/crates/registry" }
adapters    = { path = "../src-tauri/crates/adapters" }
governance  = { path = "../src-tauri/crates/governance" }
clap        = { version = "4", features = ["derive"] }
tokio       = { workspace = true }
serde_json  = { workspace = true }
```

- [ ] **Step 3: Create lib.rs stubs for each crate**

```rust
// src-tauri/crates/shared/src/lib.rs
pub mod error;
pub mod types;
pub mod manifest;
```

```rust
// src-tauri/crates/registry/src/lib.rs
pub mod audit;
pub mod blobs;
pub mod catalog;
pub mod conflicts;
pub mod install;
pub mod mcp_registry;
pub mod updates;

pub use sqlx::SqlitePool;

pub async fn db_pool(db_url: &str) -> Result<SqlitePool, sqlx::Error> {
    let pool = SqlitePool::connect(db_url).await?;
    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(pool)
}
```

Repeat for all crate `lib.rs` stubs (modules declared, bodies empty).

- [ ] **Step 4: Verify workspace compiles**

```bash
cargo check --workspace
```
Expected: all crates resolve; no code errors (empty stubs are fine).

- [ ] **Step 5: Commit**

```bash
git add Cargo.toml src-tauri/crates cli
git commit -m "feat: scaffold 6-crate Cargo workspace"
```

---

### Task 2: Tauri 2 + React 19 Setup
<!-- model: sonnet-med -->
<!-- spec: §4.2, §4.3 -->

**Files:**
- Create: `package.json`
- Create: `vite.config.ts`
- Create: `tsconfig.json`
- Create: `index.html`
- Create: `src/main.tsx`
- Create: `src/App.tsx`
- Create: `src/lib/invoke.ts`
- Create: `src-tauri/Cargo.toml`
- Create: `src-tauri/tauri.conf.json`
- Create: `src-tauri/capabilities/default.json`
- Create: `src-tauri/src/main.rs`
- Create: `src-tauri/src/state.rs`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "ai-ide-hub",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev":   "vite",
    "build": "tsc && vite build",
    "test":  "vitest run",
    "tauri": "tauri"
  },
  "dependencies": {
    "@tauri-apps/api":            "^2",
    "@tauri-apps/plugin-updater": "^2",
    "@radix-ui/react-dialog":     "^1",
    "@radix-ui/react-tabs":       "^1",
    "@radix-ui/react-toast":      "^1",
    "@monaco-editor/react":       "^4",
    "react":                      "^19",
    "react-dom":                  "^19",
    "react-router-dom":           "^6"
  },
  "devDependencies": {
    "@tauri-apps/cli":            "^2",
    "@types/react":               "^19",
    "@types/react-dom":           "^19",
    "@vitejs/plugin-react":       "^4",
    "tailwindcss":                "^4",
    "@tailwindcss/vite":          "^4",
    "typescript":                 "^5",
    "vite":                       "^5",
    "vitest":                     "^1",
    "@testing-library/react":     "^14"
  }
}
```

- [ ] **Step 2: Create vite.config.ts**

```typescript
// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, host: "localhost" },
  envPrefix: ["VITE_", "TAURI_"],
  build: { target: ["es2021", "chrome105", "safari14"], minify: !process.env.TAURI_DEBUG },
});
```

- [ ] **Step 3: Create src/main.tsx and App.tsx**

```tsx
// src/main.tsx
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>
);
```

```tsx
// src/App.tsx
import { BrowserRouter, Routes, Route } from "react-router-dom";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<div>AI IDE Hub — loading…</div>} />
      </Routes>
    </BrowserRouter>
  );
}
```

```css
/* src/index.css */
@import "tailwindcss";
```

- [ ] **Step 4: Create typed invoke wrapper**

```typescript
// src/lib/invoke.ts
import { invoke as _invoke } from "@tauri-apps/api/core";

export function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return _invoke<T>(cmd, args);
}
```

- [ ] **Step 5: Create src-tauri/Cargo.toml and main.rs**

```toml
# src-tauri/Cargo.toml
[package]
name    = "ai-ide-hub-app"
version = "0.1.0"
edition = "2021"

[lib]
name          = "ai_ide_hub_lib"
crate-type    = ["staticlib", "cdylib", "rlib"]

[dependencies]
tauri           = { version = "2", features = ["devtools"] }
tauri-plugin-updater = "2"
shared          = { path = "crates/shared" }
registry        = { path = "crates/registry" }
adapters        = { path = "crates/adapters" }
governance      = { path = "crates/governance" }
runtime         = { path = "crates/runtime" }
updater         = { path = "crates/updater" }
sdk             = { path = "crates/sdk" }
serde           = { workspace = true }
serde_json      = { workspace = true }
tokio           = { workspace = true }
tracing         = { workspace = true }
tracing-subscriber = { workspace = true }

[build-dependencies]
tauri-build = { version = "2", features = [] }
```

```rust
// src-tauri/src/main.rs
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    ai_ide_hub_lib::run();
}
```

```rust
// src-tauri/src/lib.rs
mod commands;
mod state;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            state::init(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::assets::list_assets,
            commands::assets::get_asset,
            commands::install::install_asset,
            commands::install::uninstall_asset,
            commands::doctor::run_doctor,
            commands::mcp::write_mcp_server,
            commands::mcp::list_mcp_servers,
            commands::secrets::store_secret,
            commands::update::check_updates,
            commands::export::export_zip,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

```rust
// src-tauri/src/state.rs
use registry::SqlitePool;

pub struct AppState {
    pub db: SqlitePool,
}

pub fn init(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let data_dir = app.path().app_data_dir()?;
    std::fs::create_dir_all(&data_dir)?;
    let db_url = format!("sqlite://{}/hub.sqlite?mode=rwc", data_dir.display());
    let db = tauri::async_runtime::block_on(registry::db_pool(&db_url))?;
    app.manage(AppState { db });
    Ok(())
}
```

- [ ] **Step 6: Verify Tauri dev build**

```bash
npm install
cargo tauri dev
```
Expected: window opens showing "AI IDE Hub — loading…", no panics, no compile errors.

- [ ] **Step 7: Commit**

```bash
git add package.json vite.config.ts src/ src-tauri/
git commit -m "feat: Tauri 2 + React 19 + Vite shell"
```

---

### Task 3: Database Migrations
<!-- model: opus-med -->
<!-- spec: §5.3 — READ THE SQLITE NOTE IN §5.3 BEFORE STARTING -->

**Files:**
- Create: `src-tauri/crates/registry/migrations/0001_initial.sql`
- Modify: `src-tauri/crates/registry/src/lib.rs`

- [ ] **Step 1: Write the failing test**

```rust
// src-tauri/crates/registry/src/lib.rs  (add to end)
#[cfg(test)]
mod tests {
    use sqlx::SqlitePool;

    #[sqlx::test]
    async fn migrations_run_cleanly(pool: SqlitePool) {
        // sqlx::test macro runs migrations automatically from ./migrations/
        // If we reach here, all migrations applied successfully.
        let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM assets")
            .fetch_one(&pool)
            .await
            .expect("assets table must exist after migration");
        assert_eq!(count.0, 0);
    }

    #[sqlx::test]
    async fn mcp_servers_table_exists(pool: SqlitePool) {
        sqlx::query("SELECT id FROM mcp_servers LIMIT 1")
            .fetch_optional(&pool)
            .await
            .expect("mcp_servers table must exist");
    }

    #[sqlx::test]
    async fn mcp_events_table_exists_but_empty(pool: SqlitePool) {
        let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM mcp_events")
            .fetch_one(&pool)
            .await
            .expect("mcp_events table must exist");
        // V1: table declared, never populated. See §11.
        assert_eq!(count.0, 0);
    }

    #[sqlx::test]
    async fn secrets_sentinel_allows_multiple_global_rows(pool: SqlitePool) {
        // SQLite NULL != NULL would silently allow duplicates; __global__ prevents this.
        sqlx::query(
            "INSERT INTO secrets (name, asset_id, keychain_ref, created_at) VALUES
             ('key_a', '__global__', 'ref_a', datetime('now')),
             ('key_b', '__global__', 'ref_b', datetime('now'))"
        ).execute(&pool).await.expect("two __global__ secrets must insert");

        let err = sqlx::query(
            "INSERT INTO secrets (name, asset_id, keychain_ref, created_at) VALUES
             ('key_a', '__global__', 'ref_x', datetime('now'))"
        ).execute(&pool).await;
        assert!(err.is_err(), "duplicate (name, asset_id) must be rejected by PRIMARY KEY");
    }
}
```

- [ ] **Step 2: Confirm test fails**

```bash
cargo test -p registry -- migrations_run_cleanly
```
Expected: `FAILED` — migration file does not exist yet.

- [ ] **Step 3: Write the migration**

```sql
-- src-tauri/crates/registry/migrations/0001_initial.sql
-- NOTE: SQLite TEXT affinity. NOT NULL is enforced by app layer, not SQLite engine.
-- Avoid RETURNING, SERIAL, window functions (pre-SQLite 3.25). See §5.3.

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
  install_strategy  TEXT NOT NULL DEFAULT 'symlink',
  workspace_id      TEXT
);

CREATE TABLE install_conflicts (
  id                   INTEGER PRIMARY KEY,
  asset_id             TEXT NOT NULL REFERENCES assets(id),
  target               TEXT NOT NULL,
  conflict_type        TEXT NOT NULL,        -- path | mcp_name | skill_id
  conflicting_asset_id TEXT REFERENCES assets(id),
  conflict_detail      TEXT NOT NULL,
  detected_at          TEXT NOT NULL,
  resolved_at          TEXT,
  resolution           TEXT                 -- kept_existing | replaced | renamed | user_choice
);

CREATE TABLE eval_runs (
  id          INTEGER PRIMARY KEY,
  asset_id    TEXT NOT NULL REFERENCES assets(id),
  harness     TEXT NOT NULL,
  score       REAL,
  started_at  TEXT NOT NULL,
  finished_at TEXT,
  log_ref     TEXT                           -- blob SHA-256, NOT a blob
  -- V1: table declared; no harness execution. See §10 and §21.5.
);

CREATE TABLE mcp_servers (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  binary_path   TEXT NOT NULL,
  transport     TEXT NOT NULL DEFAULT 'stdio',
  -- V2: Http/Sse transport variants populated when supervisor lands. See §21.2.
  secret_refs   TEXT,                        -- JSON array of keychain key names
  config_json   TEXT NOT NULL,
  added_at      TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE mcp_server_targets (
  server_id   TEXT REFERENCES mcp_servers(id) ON DELETE CASCADE,
  target      TEXT NOT NULL,
  config_path TEXT NOT NULL,
  written_at  TEXT NOT NULL,
  PRIMARY KEY (server_id, target)
);

-- V1: table declared, never populated (no MCP process supervisor in V1). See §11 and §21.2.
CREATE TABLE mcp_events (
  id            INTEGER PRIMARY KEY,
  ts            TEXT NOT NULL,
  session_id    TEXT NOT NULL,
  server_id     TEXT NOT NULL,
  tool_name     TEXT NOT NULL,
  status        TEXT NOT NULL,
  latency_ms    INTEGER,
  input_tokens  INTEGER,
  output_tokens INTEGER,
  error_code    TEXT,
  expires_at    TEXT NOT NULL
);
CREATE INDEX idx_mcp_events_server  ON mcp_events(server_id, ts);
CREATE INDEX idx_mcp_events_expires ON mcp_events(expires_at);

CREATE TABLE secrets (
  name          TEXT NOT NULL,
  asset_id      TEXT NOT NULL DEFAULT '__global__',
  keychain_ref  TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  PRIMARY KEY (name, asset_id)
);

CREATE TABLE audit_log (
  id           INTEGER PRIMARY KEY,
  ts           TEXT NOT NULL,
  source       TEXT NOT NULL,
  actor        TEXT,
  action       TEXT NOT NULL,
  subject      TEXT NOT NULL,
  before       TEXT,
  after        TEXT,
  workspace_id TEXT
);

CREATE TABLE module_updates (
  module_id        TEXT NOT NULL,
  module_type      TEXT NOT NULL,
  current_version  TEXT NOT NULL,
  latest_version   TEXT,
  last_checked     TEXT NOT NULL,
  last_updated     TEXT,
  update_strategy  TEXT NOT NULL DEFAULT 'scheduled',
  rollback_version TEXT,
  status           TEXT NOT NULL DEFAULT 'ok',
  PRIMARY KEY (module_id, module_type)
);
```

- [ ] **Step 4: Run tests**

```bash
cargo test -p registry
```
Expected: all 4 migration tests pass.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/crates/registry/
git commit -m "feat: initial SQLite schema migration"
```

---

### Task 4: HubError Enum
<!-- model: opus-med -->
<!-- spec: §4.4 — READ §4.4 BEFORE STARTING -->

**Files:**
- Create: `src-tauri/crates/shared/src/error.rs`
- Modify: `src-tauri/crates/shared/src/lib.rs`

- [ ] **Step 1: Write the failing tests**

```rust
// src-tauri/crates/shared/src/error.rs  (add #[cfg(test)] block at end)
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hub_error_serializes_to_json() {
        let e = HubError::AssetNotFound { id: "test-skill".into() };
        let json = serde_json::to_string(&e).unwrap();
        assert!(json.contains("AssetNotFound"), "variant name must appear in JSON: {json}");
        assert!(json.contains("test-skill"));
    }

    #[test]
    fn wildcard_match_compiles_with_non_exhaustive() {
        // If #[non_exhaustive] is missing, this match would be exhaustive and the
        // _ arm would trigger an `unreachable_patterns` lint warning.
        let e: HubError = HubError::Internal("test".into());
        let _msg = match e {
            HubError::AssetNotFound { id } => id,
            HubError::Internal(msg)       => msg,
            _ => "other".into(),   // must compile without warning
        };
    }

    #[test]
    fn v2_stubs_are_present() {
        // Ensure V2 stub variants exist in the enum even though their subsystems
        // are not implemented. Compilation == existence check.
        let _variants: &[fn() -> HubError] = &[
            || HubError::McpSupervisorError,
            || HubError::EvalHarnessError,
            || HubError::CloudSyncError,
        ];
    }
}
```

- [ ] **Step 2: Confirm tests fail**

```bash
cargo test -p shared
```
Expected: `error[E0432]: unresolved import` — `error.rs` not yet written.

- [ ] **Step 3: Write HubError**

```rust
// src-tauri/crates/shared/src/error.rs
use std::path::PathBuf;

#[non_exhaustive]
#[derive(Debug, thiserror::Error, serde::Serialize)]
#[serde(tag = "type", content = "data")]
pub enum HubError {
    // ── Registry / catalog ──────────────────────────────────────────────────
    #[error("asset not found: {id}")]
    AssetNotFound { id: String },

    #[error("manifest validation failed: {detail}")]
    ManifestInvalid { detail: String },

    #[error("content hash mismatch for asset {id}")]
    ContentHashMismatch { id: String },

    // ── Install ──────────────────────────────────────────────────────────────
    #[error("install failed for {asset_id} on {target}: {reason}")]
    InstallFailed { asset_id: String, target: String, reason: String },

    #[error("conflict on install: {conflict_type} — {detail}")]
    InstallConflict { conflict_type: String, detail: String },

    #[error("symlink creation failed at {path}")]
    SymlinkFailed { path: PathBuf },

    #[error("path traversal rejected: {path} escapes skills directory")]
    PathTraversal { path: PathBuf },

    // ── IDE adapter ──────────────────────────────────────────────────────────
    #[error("IDE {ide} not detected")]
    IdeNotDetected { ide: String },

    #[error("IDE {ide} version {version} is not supported")]
    IdeVersionUnsupported { ide: String, version: String },

    // ── MCP config (V1 config-management scope) ───────────────────────────────
    #[error("MCP config write failed for {ide}: {detail}")]
    McpConfigWriteFailed { ide: String, detail: String },

    #[error("MCP binary not found: {binary}")]
    McpBinaryNotFound { binary: String },

    // V2: replace stub with real supervisor errors
    // See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.2
    #[error("MCP supervisor error (V2)")]
    McpSupervisorError,

    // ── Secrets / keychain ────────────────────────────────────────────────────
    #[error("keychain access denied for secret {name}")]
    KeychainDenied { name: String },

    #[error("secret not found: {name}")]
    SecretNotFound { name: String },

    // ── Token optimizer ───────────────────────────────────────────────────────
    #[error("optimizer strategy {strategy} failed: {detail}")]
    OptimizerFailed { strategy: String, detail: String },

    // V2: replace stub with real harness errors
    // See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.5
    #[error("eval harness error (V2)")]
    EvalHarnessError,

    // V2: replace stub with real sync errors
    // See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.7
    #[error("cloud sync error (V2)")]
    CloudSyncError,

    // ── Plugin / extension ───────────────────────────────────────────────────
    #[error("extension {id} failed to load: {detail}")]
    ExtensionLoadFailed { id: String, detail: String },

    #[error("extension {id} is not signed")]
    ExtensionUnsigned { id: String },

    // ── URL import ────────────────────────────────────────────────────────────
    #[error("URL import failed for {url}: {detail}")]
    UrlImportFailed { url: String, detail: String },

    // ── I/O and database ─────────────────────────────────────────────────────
    #[error("database error: {0}")]
    Database(
        #[from]
        #[serde(skip)]
        sqlx::Error,
    ),

    #[error("I/O error: {0}")]
    Io(
        #[from]
        #[serde(skip)]
        std::io::Error,
    ),

    // ── Catch-all ────────────────────────────────────────────────────────────
    #[error("internal error: {0}")]
    Internal(String),
}
```

```rust
// src-tauri/crates/shared/src/lib.rs
pub mod error;
pub mod types;
pub mod manifest;

pub use error::HubError;
```

- [ ] **Step 4: Run tests**

```bash
cargo test -p shared
```
Expected: all 3 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/crates/shared/
git commit -m "feat: HubError enum with #[non_exhaustive] and V2 stubs"
```

---

### Task 5: Shared Types + Manifest Schema
<!-- model: sonnet-med -->
<!-- spec: §5.1, §5.2 -->

**Files:**
- Create: `src-tauri/crates/shared/src/types.rs`
- Create: `src-tauri/crates/shared/src/manifest.rs`

- [ ] **Step 1: Write failing test**

```rust
// src-tauri/crates/shared/src/manifest.rs (add at end)
#[cfg(test)]
mod tests {
    use super::*;

    const VALID_YAML: &str = r#"
schema: aih/v1
id: test-skill
kind: skill
version: 1.0.0
name: Test Skill
description: A test skill
author:
  name: Alice
  github: alice
license: MIT
repo: https://github.com/alice/test-skill
targets: [claude-code]
capabilities: [planning]
dependencies: []
requires:
  runtimes: []
  secrets: []
trust:
  signed_by: "ed25519:abc123"
  scanned_at: "2026-05-04T00:00:00Z"
  scanner: codex-plugin-scanner-1.4
popularity:
  stars: 100
  downloads: 500
  last_updated: "2026-05-01"
evals:
  composite_score: 0.85
  last_run: "2026-05-01"
optimizer_max_level: lossless
install:
  source:
    type: git
    url: https://github.com/alice/test-skill
    ref: v1.0.0
  layout: skill
"#;

    #[test]
    fn valid_manifest_parses() {
        let m: AssetManifest = serde_yaml::from_str(VALID_YAML).unwrap();
        assert_eq!(m.id, "test-skill");
        assert_eq!(m.kind, AssetKind::Skill);
    }

    #[test]
    fn missing_required_field_fails() {
        let bad = "schema: aih/v1\nkind: skill\n"; // missing id, version, name
        let result = serde_yaml::from_str::<AssetManifest>(bad);
        assert!(result.is_err());
    }
}
```

- [ ] **Step 2: Confirm tests fail**

```bash
cargo test -p shared -- manifest
```

- [ ] **Step 3: Write types and manifest**

```rust
// src-tauri/crates/shared/src/types.rs
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum AssetKind {
    Skill,
    McpServer,
    PromptPack,
    IdeRule,
    Agent,
    Script,
    PolicyPack,
    AgentsMd,
    Extension,
    // V1.1: webhook-template kind. See §21.10.7
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum TrustTier { Verified, Community, Experimental }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum InstallStatus { Installed, Broken, Drifted, Conflict }

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Installation {
    pub id: i64,
    pub asset_id: String,
    pub target: String,
    pub version: String,
    pub status: InstallStatus,
    pub installed_at: String,
    pub install_path: String,
    pub install_strategy: String,
}
```

```rust
// src-tauri/crates/shared/src/manifest.rs
use serde::{Deserialize, Serialize};
use crate::types::AssetKind;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetManifest {
    pub schema:      String,
    pub id:          String,
    pub kind:        AssetKind,
    pub version:     String,
    pub name:        String,
    pub description: Option<String>,
    pub author:      Option<serde_json::Value>,
    pub license:     Option<String>,
    pub repo:        Option<String>,
    pub targets:     Vec<String>,
    pub capabilities: Vec<String>,
    pub evals:       Option<EvalsMeta>,
    pub optimizer_max_level: Option<String>,
    pub trust:       Option<TrustMeta>,
    pub compatibility: Option<CompatMeta>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvalsMeta {
    pub composite_score: Option<f64>,
    pub last_run:        Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrustMeta {
    pub signed_by:  Option<String>,
    pub scanned_at: Option<String>,
    pub scanner:    Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompatMeta {
    pub native_target:  Option<String>,
    pub adaptable_to:   Vec<String>,
}
```

Add `serde_yaml = "0.9"` to `shared/Cargo.toml` dev-dependencies.

- [ ] **Step 4: Run tests**

```bash
cargo test -p shared
```

- [ ] **Step 5: Commit**

```bash
git add src-tauri/crates/shared/
git commit -m "feat: shared types and manifest schema"
```

---

### Task 6: Audit Log Helper
<!-- model: sonnet-low -->
<!-- spec: §12.3 -->

**Files:**
- Create: `src-tauri/crates/registry/src/audit.rs`

- [ ] **Step 1: Write failing test**

```rust
// src-tauri/crates/registry/src/audit.rs
#[cfg(test)]
mod tests {
    use super::*;

    #[sqlx::test(migrations = "migrations")]
    async fn log_event_inserts_row(pool: sqlx::SqlitePool) {
        log_event(&pool, "ui", None, "install", "skill:test-skill", None, None)
            .await
            .unwrap();

        let row: (String, String) =
            sqlx::query_as("SELECT action, subject FROM audit_log WHERE action = 'install'")
                .fetch_one(&pool)
                .await
                .unwrap();

        assert_eq!(row.0, "install");
        assert_eq!(row.1, "skill:test-skill");
    }
}
```

- [ ] **Step 2: Confirm test fails**

```bash
cargo test -p registry -- log_event
```

- [ ] **Step 3: Implement**

```rust
// src-tauri/crates/registry/src/audit.rs
use sqlx::SqlitePool;
use crate::HubError;

pub async fn log_event(
    pool: &SqlitePool,
    source: &str,
    actor: Option<&str>,
    action: &str,
    subject: &str,
    before: Option<&str>,
    after: Option<&str>,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO audit_log (ts, source, actor, action, subject, before, after)
         VALUES (datetime('now'), ?, ?, ?, ?, ?, ?)"
    )
    .bind(source)
    .bind(actor)
    .bind(action)
    .bind(subject)
    .bind(before)
    .bind(after)
    .execute(pool)
    .await?;
    Ok(())
}
```

- [ ] **Step 4: Run tests**

```bash
cargo test -p registry -- log_event
```

- [ ] **Step 5: Commit**

```bash
git add src-tauri/crates/registry/src/audit.rs
git commit -m "feat: audit_log write helper"
```

---

### Task 7: Blob Store
<!-- model: sonnet-med -->
<!-- spec: §5.3 blob store paragraph -->

**Files:**
- Create: `src-tauri/crates/registry/src/blobs.rs`

- [ ] **Step 1: Write failing tests**

```rust
// src-tauri/crates/registry/src/blobs.rs
#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn store_and_retrieve_roundtrip() {
        let dir = TempDir::new().unwrap();
        let store = BlobStore::new(dir.path().to_path_buf());
        let content = b"hello blob content";
        let hash = store.store(content).unwrap();
        assert_eq!(hash.len(), 64, "SHA-256 hex is 64 chars");
        let retrieved = store.retrieve(&hash).unwrap();
        assert_eq!(retrieved, content);
    }

    #[test]
    fn gc_removes_unreferenced_old_blobs() {
        let dir = TempDir::new().unwrap();
        let store = BlobStore::new(dir.path().to_path_buf());
        let hash = store.store(b"old content").unwrap();
        let path = store.path_for(&hash);
        // Backdate the file modification time by 100 days
        let old_time = std::time::SystemTime::now()
            - std::time::Duration::from_secs(100 * 86400);
        filetime::set_file_mtime(&path, filetime::FileTime::from_system_time(old_time)).unwrap();
        store.gc(90).unwrap(); // delete blobs older than 90 days
        assert!(!path.exists(), "old blob should have been deleted");
    }

    #[test]
    fn gc_keeps_recent_blobs() {
        let dir = TempDir::new().unwrap();
        let store = BlobStore::new(dir.path().to_path_buf());
        let hash = store.store(b"new content").unwrap();
        store.gc(90).unwrap();
        assert!(store.path_for(&hash).exists(), "recent blob should survive GC");
    }
}
```

Add `filetime = "0.2"` to `registry/Cargo.toml` dev-dependencies.

- [ ] **Step 2: Confirm tests fail**

```bash
cargo test -p registry -- blobs
```

- [ ] **Step 3: Implement**

```rust
// src-tauri/crates/registry/src/blobs.rs
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};

pub struct BlobStore {
    root: PathBuf,
}

impl BlobStore {
    pub fn new(root: PathBuf) -> Self {
        Self { root }
    }

    pub fn path_for(&self, hash: &str) -> PathBuf {
        self.root.join(&hash[..2]).join(format!("{}.bin", hash))
    }

    pub fn store(&self, content: &[u8]) -> std::io::Result<String> {
        let hash = hex::encode(Sha256::digest(content));
        let path = self.path_for(&hash);
        if !path.exists() {
            std::fs::create_dir_all(path.parent().unwrap())?;
            std::fs::write(&path, content)?;
        }
        Ok(hash)
    }

    pub fn retrieve(&self, hash: &str) -> std::io::Result<Vec<u8>> {
        std::fs::read(self.path_for(hash))
    }

    /// Delete blobs not modified within the last `max_age_days` days.
    pub fn gc(&self, max_age_days: u64) -> std::io::Result<()> {
        let cutoff = std::time::SystemTime::now()
            - std::time::Duration::from_secs(max_age_days * 86400);
        for prefix_dir in self.root.read_dir()?.flatten() {
            for entry in prefix_dir.path().read_dir()?.flatten() {
                let modified = entry.metadata()?.modified()?;
                if modified < cutoff {
                    std::fs::remove_file(entry.path())?;
                }
            }
        }
        Ok(())
    }
}
```

- [ ] **Step 4: Run tests**

```bash
cargo test -p registry -- blobs
```

- [ ] **Step 5: Commit**

```bash
git add src-tauri/crates/registry/src/blobs.rs
git commit -m "feat: content-addressed blob store with GC"
```

---

### Task 8: Feature Flag System
<!-- model: sonnet-low -->
<!-- spec: §8.3 -->

**Files:**
- Create: `src-tauri/src/config.rs`
- Create: `src/hooks/useFeature.ts`

- [ ] **Step 1: Write failing test (Rust side)**

```rust
// src-tauri/src/config.rs
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn feature_defaults_to_true_when_absent() {
        let cfg = HubConfig::default();
        assert!(cfg.feature_enabled("mcp_runtime"));
    }

    #[test]
    fn feature_can_be_disabled() {
        let mut cfg = HubConfig::default();
        cfg.features.insert("telemetry".into(), false);
        assert!(!cfg.feature_enabled("telemetry"));
    }
}
```

- [ ] **Step 2: Implement (Rust)**

```rust
// src-tauri/src/config.rs
use std::collections::HashMap;

#[derive(Debug, Default, serde::Serialize, serde::Deserialize)]
pub struct HubConfig {
    pub ides_enabled: Vec<String>,
    pub features:     HashMap<String, bool>,
}

impl HubConfig {
    pub fn feature_enabled(&self, key: &str) -> bool {
        *self.features.get(key).unwrap_or(&true)
    }
}
```

- [ ] **Step 3: Write failing test (React hook)**

```typescript
// src/hooks/useFeature.test.ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useFeature } from './useFeature';

vi.mock('../lib/invoke', () => ({
  invoke: vi.fn().mockResolvedValue({ mcp_runtime: true, telemetry: false }),
}));

describe('useFeature', () => {
  it('returns true for enabled feature', async () => {
    const { result, rerender } = renderHook(() => useFeature('mcp_runtime'));
    await vi.runAllTimersAsync();
    rerender();
    expect(result.current).toBe(true);
  });
});
```

- [ ] **Step 4: Implement (React)**

```typescript
// src/hooks/useFeature.ts
import { useState, useEffect } from 'react';
import { invoke } from '../lib/invoke';

let featuresCache: Record<string, boolean> | null = null;

export function useFeature(key: string): boolean {
  const [enabled, setEnabled] = useState<boolean>(true);

  useEffect(() => {
    if (featuresCache) {
      setEnabled(featuresCache[key] ?? true);
      return;
    }
    invoke<Record<string, boolean>>('get_feature_flags').then(flags => {
      featuresCache = flags;
      setEnabled(flags[key] ?? true);
    });
  }, [key]);

  return enabled;
}
```

- [ ] **Step 5: Run both**

```bash
cargo test -p ai-ide-hub-app -- config
npm test -- useFeature
```

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src/config.rs src/hooks/useFeature.ts
git commit -m "feat: feature flag system (Rust config + React hook)"
```

---

## Phase 2 — Security Layer

### Task 9: Keychain Integration
<!-- model: opus-max -->
<!-- spec: §6.7 — READ §6.7 AND §12.2 BEFORE STARTING -->
<!-- CRITICAL: No secret values ever reach disk or SQLite. Only keychain references are stored. -->

**Files:**
- Create: `src-tauri/crates/governance/src/secrets.rs`

- [ ] **Step 1: Write failing tests**

```rust
// src-tauri/crates/governance/src/secrets.rs
#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::SqlitePool;

    #[sqlx::test(migrations = "../../registry/migrations")]
    async fn store_and_retrieve_secret(pool: SqlitePool) {
        let mgr = SecretsManager::new(pool.clone(), "test-service".into());
        mgr.store("my_api_key", None, "secret_value_123").await.unwrap();

        // The value must NOT be in SQLite
        let row: (String,) =
            sqlx::query_as("SELECT keychain_ref FROM secrets WHERE name = 'my_api_key'")
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_ne!(row.0, "secret_value_123", "secret value must not be stored in SQLite");

        // But retrieval must return the original value
        let retrieved = mgr.retrieve("my_api_key", None).await.unwrap();
        assert_eq!(retrieved, "secret_value_123");
    }

    #[sqlx::test(migrations = "../../registry/migrations")]
    async fn global_sentinel_prevents_duplicate_key(pool: SqlitePool) {
        let mgr = SecretsManager::new(pool.clone(), "test-service".into());
        mgr.store("dup_key", None, "val1").await.unwrap();
        // Storing again should overwrite, not create a duplicate
        mgr.store("dup_key", None, "val2").await.unwrap();

        let count: (i64,) =
            sqlx::query_as("SELECT COUNT(*) FROM secrets WHERE name = 'dup_key'")
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(count.0, 1, "upsert should keep exactly one row");
    }

    #[sqlx::test(migrations = "../../registry/migrations")]
    async fn retrieve_missing_secret_returns_error(pool: SqlitePool) {
        let mgr = SecretsManager::new(pool.clone(), "test-service".into());
        let result = mgr.retrieve("nonexistent", None).await;
        assert!(matches!(result, Err(shared::HubError::SecretNotFound { .. })));
    }
}
```

- [ ] **Step 2: Confirm tests fail**

```bash
cargo test -p governance -- secrets
```

- [ ] **Step 3: Implement**

```rust
// src-tauri/crates/governance/src/secrets.rs
use keyring::Entry;
use sqlx::SqlitePool;
use shared::HubError;

pub struct SecretsManager {
    pool:    SqlitePool,
    service: String,
}

impl SecretsManager {
    pub fn new(pool: SqlitePool, service: String) -> Self {
        Self { pool, service }
    }

    /// Store `secret_value` in the OS keychain; record only the lookup key in SQLite.
    /// `asset_id = None` uses the `'__global__'` sentinel (see §5.3).
    pub async fn store(
        &self,
        name: &str,
        asset_id: Option<&str>,
        secret_value: &str,
    ) -> Result<(), HubError> {
        let aid = asset_id.unwrap_or("__global__");
        // Keychain key = "<service>/<asset_id>/<name>" for namespacing
        let keychain_key = format!("{}/{}/{}", self.service, aid, name);
        let entry = Entry::new(&self.service, &keychain_key)
            .map_err(|e| HubError::KeychainDenied { name: name.to_string() })?;
        entry.set_password(secret_value)
            .map_err(|_| HubError::KeychainDenied { name: name.to_string() })?;

        // Upsert: only store the lookup key, never the value
        sqlx::query(
            "INSERT INTO secrets (name, asset_id, keychain_ref, created_at)
             VALUES (?, ?, ?, datetime('now'))
             ON CONFLICT(name, asset_id) DO UPDATE SET keychain_ref = excluded.keychain_ref"
        )
        .bind(name)
        .bind(aid)
        .bind(&keychain_key)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Retrieve `name` from the OS keychain.
    pub async fn retrieve(&self, name: &str, asset_id: Option<&str>) -> Result<String, HubError> {
        let aid = asset_id.unwrap_or("__global__");
        let row: Option<(String,)> =
            sqlx::query_as("SELECT keychain_ref FROM secrets WHERE name = ? AND asset_id = ?")
                .bind(name)
                .bind(aid)
                .fetch_optional(&self.pool)
                .await?;

        let keychain_key = row
            .ok_or_else(|| HubError::SecretNotFound { name: name.to_string() })?
            .0;

        let entry = Entry::new(&self.service, &keychain_key)
            .map_err(|_| HubError::KeychainDenied { name: name.to_string() })?;
        entry.get_password()
            .map_err(|_| HubError::SecretNotFound { name: name.to_string() })
    }

    pub async fn delete(&self, name: &str, asset_id: Option<&str>) -> Result<(), HubError> {
        let aid = asset_id.unwrap_or("__global__");
        let row: Option<(String,)> =
            sqlx::query_as("SELECT keychain_ref FROM secrets WHERE name = ? AND asset_id = ?")
                .bind(name).bind(aid)
                .fetch_optional(&self.pool).await?;

        if let Some((keychain_key,)) = row {
            if let Ok(entry) = Entry::new(&self.service, &keychain_key) {
                let _ = entry.delete_credential(); // best effort
            }
            sqlx::query("DELETE FROM secrets WHERE name = ? AND asset_id = ?")
                .bind(name).bind(aid)
                .execute(&self.pool).await?;
        }
        Ok(())
    }
}
```

- [ ] **Step 4: Run tests**

```bash
cargo test -p governance -- secrets
```
Expected: all 3 tests pass. Note: these tests write to the OS keychain; clean up test entries after runs on developer machines.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/crates/governance/src/secrets.rs
git commit -m "feat: keychain secrets manager (values never touch disk/SQLite)"
```

---

### Task 10: Symlink Traversal Prevention
<!-- model: opus-max -->
<!-- spec: §6.2, §12.2 security model -->
<!-- CRITICAL: path escaping skills_dir is a filesystem traversal vulnerability -->

**Files:**
- Create: `src-tauri/crates/adapters/src/install.rs`

- [ ] **Step 1: Write failing tests**

```rust
// src-tauri/crates/adapters/src/install.rs
#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn rejects_path_traversal_via_dotdot() {
        let skills_dir = TempDir::new().unwrap();
        let escape = skills_dir.path().join("../../../etc/passwd");
        let result = safe_symlink(&escape, &PathBuf::from("/tmp/source"), skills_dir.path());
        assert!(
            matches!(result, Err(shared::HubError::PathTraversal { .. })),
            ".. traversal must be rejected"
        );
    }

    #[test]
    fn rejects_symlink_pointing_outside_skills_dir() {
        let skills_dir = TempDir::new().unwrap();
        let target = skills_dir.path().join("my-skill");
        // Source is outside skills_dir — this is a different check (destination symlink)
        // We verify the *destination* stays within skills_dir
        let outside_dest = PathBuf::from("/etc/cron.d/hub-skill");
        let result = safe_symlink(&outside_dest, &PathBuf::from("/tmp/source"), skills_dir.path());
        assert!(matches!(result, Err(shared::HubError::PathTraversal { .. })));
    }

    #[test]
    fn valid_symlink_within_skills_dir_succeeds() {
        let skills_dir = TempDir::new().unwrap();
        let source = skills_dir.path().join("asset-store").join("skill-content.md");
        std::fs::create_dir_all(source.parent().unwrap()).unwrap();
        std::fs::write(&source, b"# skill content").unwrap();
        let dest = skills_dir.path().join("my-skill");
        let result = safe_symlink(&dest, &source, skills_dir.path());
        assert!(result.is_ok(), "{result:?}");
        assert!(dest.is_symlink());
    }

    #[test]
    fn safe_copy_within_skills_dir_succeeds() {
        let skills_dir = TempDir::new().unwrap();
        let source = skills_dir.path().join("source.md");
        std::fs::write(&source, b"content").unwrap();
        let dest = skills_dir.path().join("copied.md");
        let result = safe_copy(&dest, &source, skills_dir.path());
        assert!(result.is_ok());
        assert_eq!(std::fs::read(&dest).unwrap(), b"content");
    }
}
```

- [ ] **Step 2: Confirm tests fail**

```bash
cargo test -p adapters -- install
```

- [ ] **Step 3: Implement**

```rust
// src-tauri/crates/adapters/src/install.rs
use std::path::{Path, PathBuf};
use shared::HubError;

/// Create a symlink at `dest` pointing to `source`.
/// Both `dest` and `source` must reside within `skills_dir` (canonicalized).
/// Rejects path traversal attempts.
pub fn safe_symlink(
    dest:       &Path,
    source:     &Path,
    skills_dir: &Path,
) -> Result<(), HubError> {
    let canonical_root = skills_dir
        .canonicalize()
        .unwrap_or_else(|_| skills_dir.to_path_buf());

    // Resolve dest without following symlinks (it doesn't exist yet)
    let resolved_dest = normalize_path(dest);
    if !resolved_dest.starts_with(&canonical_root) {
        return Err(HubError::PathTraversal { path: dest.to_path_buf() });
    }

    if let Some(parent) = resolved_dest.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| HubError::Io(e))?;
    }

    #[cfg(unix)]
    std::os::unix::fs::symlink(source, &resolved_dest)
        .map_err(|_| HubError::SymlinkFailed { path: resolved_dest.clone() })?;

    #[cfg(windows)]
    {
        // Windows requires developer mode or elevated privileges for symlinks.
        // On failure the caller retries with safe_copy() per §6.2.
        if source.is_dir() {
            std::os::windows::fs::symlink_dir(source, &resolved_dest)
                .map_err(|_| HubError::SymlinkFailed { path: resolved_dest.clone() })?;
        } else {
            std::os::windows::fs::symlink_file(source, &resolved_dest)
                .map_err(|_| HubError::SymlinkFailed { path: resolved_dest.clone() })?;
        }
    }

    Ok(())
}

/// Copy `source` to `dest`. `dest` must reside within `skills_dir`.
pub fn safe_copy(
    dest:       &Path,
    source:     &Path,
    skills_dir: &Path,
) -> Result<(), HubError> {
    let canonical_root = skills_dir
        .canonicalize()
        .unwrap_or_else(|_| skills_dir.to_path_buf());

    let resolved_dest = normalize_path(dest);
    if !resolved_dest.starts_with(&canonical_root) {
        return Err(HubError::PathTraversal { path: dest.to_path_buf() });
    }

    if let Some(parent) = resolved_dest.parent() {
        std::fs::create_dir_all(parent).map_err(HubError::Io)?;
    }
    std::fs::copy(source, &resolved_dest).map_err(HubError::Io)?;
    Ok(())
}

/// Resolve `.` and `..` components without requiring the path to exist.
fn normalize_path(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for component in path.components() {
        match component {
            std::path::Component::ParentDir => { out.pop(); }
            std::path::Component::CurDir    => {}
            c                               => out.push(c),
        }
    }
    out
}
```

- [ ] **Step 4: Run tests**

```bash
cargo test -p adapters -- install
```

- [ ] **Step 5: Commit**

```bash
git add src-tauri/crates/adapters/src/install.rs
git commit -m "feat: safe_symlink/safe_copy with path traversal prevention"
```

---

### Task 11: Composio OAuth Flow
<!-- model: opus-max -->
<!-- spec: §6.6.5, §6.7 — READ BOTH BEFORE STARTING -->
<!-- Token must go to keychain only. Never lands in config until write pipeline runs. -->

**Files:**
- Create: `src-tauri/crates/governance/src/composio.rs`
- Modify: `src-tauri/src/commands/secrets.rs` (Tauri command surface)

- [ ] **Step 1: Write failing tests**

```rust
// src-tauri/crates/governance/src/composio.rs
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn composio_keychain_key_is_constant() {
        assert_eq!(COMPOSIO_TOKEN_KEY, "composio.session");
    }

    #[tokio::test]
    async fn exchange_stores_to_keychain_not_sqlite() {
        // Uses a mock — actual OAuth network calls are not made in unit tests.
        // Integration test for full flow is in tests/integration/.
        let mock_token = "tok_test_abc123";
        let (pool, mgr) = test_pool_and_mgr().await;

        // Simulate the final step (token in hand, store it)
        store_composio_token(&mgr, mock_token).await.unwrap();

        // SQLite must NOT contain the token value
        let rows: Vec<(String,)> =
            sqlx::query_as("SELECT keychain_ref FROM secrets WHERE name = 'composio.session'")
                .fetch_all(&pool)
                .await
                .unwrap();
        assert_eq!(rows.len(), 1);
        assert_ne!(rows[0].0, mock_token, "token must not appear in SQLite");

        // Retrieval round-trip
        let retrieved = mgr.retrieve(COMPOSIO_TOKEN_KEY, None).await.unwrap();
        assert_eq!(retrieved, mock_token);
    }

    async fn test_pool_and_mgr() -> (sqlx::SqlitePool, crate::secrets::SecretsManager) {
        let pool = sqlx::SqlitePool::connect(":memory:").await.unwrap();
        sqlx::migrate!("../../registry/migrations").run(&pool).await.unwrap();
        let mgr = crate::secrets::SecretsManager::new(pool.clone(), "hub-test".into());
        (pool, mgr)
    }
}
```

- [ ] **Step 2: Confirm tests fail**

```bash
cargo test -p governance -- composio
```

- [ ] **Step 3: Implement**

```rust
// src-tauri/crates/governance/src/composio.rs
use crate::secrets::SecretsManager;
use shared::HubError;

pub const COMPOSIO_TOKEN_KEY: &str = "composio.session";

/// Step 1 of OAuth: return the URL the user must open in their browser.
pub fn composio_auth_start_url(redirect_port: u16) -> String {
    // Real implementation: construct Composio OAuth URL with redirect to localhost:{port}
    format!(
        "https://backend.composio.dev/api/v1/client/auth/github?redirectUri=http://localhost:{}/composio/callback",
        redirect_port
    )
}

/// Step 2: exchange the auth code for a session token, store to keychain.
/// Called by the Tauri command after the localhost callback delivers the code.
pub async fn composio_complete_auth(
    mgr: &SecretsManager,
    auth_code: &str,
) -> Result<(), HubError> {
    // Exchange code for token via Composio's token endpoint.
    // In production this makes an HTTPS POST; here we show the structure.
    let token = exchange_code_for_token(auth_code).await?;
    store_composio_token(mgr, &token).await
}

pub async fn store_composio_token(
    mgr: &SecretsManager,
    token: &str,
) -> Result<(), HubError> {
    mgr.store(COMPOSIO_TOKEN_KEY, None, token).await
}

pub async fn get_composio_token(mgr: &SecretsManager) -> Result<String, HubError> {
    mgr.retrieve(COMPOSIO_TOKEN_KEY, None).await
}

async fn exchange_code_for_token(code: &str) -> Result<String, HubError> {
    // Real network call omitted here; returns token string.
    // For testing, inject via mock in integration tests.
    let client = reqwest::Client::new();
    let resp = client
        .post("https://backend.composio.dev/api/v1/client/auth/token")
        .json(&serde_json::json!({ "code": code }))
        .send()
        .await
        .map_err(|e| HubError::Internal(e.to_string()))?;
    let body: serde_json::Value = resp.json().await
        .map_err(|e| HubError::Internal(e.to_string()))?;
    body["token"]
        .as_str()
        .map(|s| s.to_string())
        .ok_or_else(|| HubError::Internal("composio token not in response".into()))
}
```

Add `reqwest = { version = "0.11", features = ["json"] }` to `governance/Cargo.toml`.

- [ ] **Step 4: Run tests**

```bash
cargo test -p governance -- composio
```

- [ ] **Step 5: Commit**

```bash
git add src-tauri/crates/governance/
git commit -m "feat: Composio OAuth flow (token keychain-only)"
```

---

## Phase 3 — IDE Adapters

### Task 12: IdeAdapter Trait and Core Types
<!-- model: opus-med -->
<!-- spec: §6.1 — READ §6.1 AND §6.6.6 FORWARD-COMPAT SECTION BEFORE STARTING -->

**Files:**
- Create: `src-tauri/crates/adapters/src/lib.rs`

- [ ] **Step 1: Write failing test**

```rust
// src-tauri/crates/adapters/src/lib.rs
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mcp_transport_is_single_variant_in_v1() {
        // Verify only Stdio is constructable (Http/Sse are commented stubs)
        let t = McpTransport::Stdio {
            command: PathBuf::from("npx"),
            args: vec!["firecrawl-mcp".into()],
            cwd: None,
        };
        assert!(matches!(t, McpTransport::Stdio { .. }));
    }

    #[test]
    fn mcp_server_entry_stores_refs_not_values() {
        let entry = McpServerEntry {
            id:       "github".into(),
            asset_id: Some("github-mcp".into()),
            transport: McpTransport::Stdio {
                command: PathBuf::from("gh-mcp"),
                args: vec![],
                cwd: None,
            },
            env_refs: vec![KeychainRef { name: "GITHUB_TOKEN".into(), asset_id: None }],
        };
        // env_refs contain reference names, not values
        assert_eq!(entry.env_refs[0].name, "GITHUB_TOKEN");
    }
}
```

- [ ] **Step 2: Confirm test fails**

```bash
cargo test -p adapters -- lib
```

- [ ] **Step 3: Implement the trait**

```rust
// src-tauri/crates/adapters/src/lib.rs
pub mod detection;
pub mod install;
pub mod compatibility;
pub mod claude_code;
pub mod vscode_copilot;
pub mod codex;
pub mod antigravity;

use std::path::PathBuf;
use shared::{HubError, types::AssetKind};

// Re-export install helpers
pub use install::{safe_symlink, safe_copy};

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct DetectionResult {
    pub installed:     bool,
    pub version:       Option<String>,
    pub install_path:  Option<PathBuf>,
    pub config_path:   Option<PathBuf>,
    pub not_found_reason: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct InstalledRef {
    pub asset_id:      String,
    pub install_path:  PathBuf,
    pub install_strategy: String,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct AdaptedAsset {
    pub content: String,
    pub format:  String,
    pub capability_gaps: Vec<String>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct InstallReport {
    pub asset_id:         String,
    pub target:           String,
    pub install_path:     PathBuf,
    pub install_strategy: String,
    pub warnings:         Vec<String>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct BinaryVerification {
    pub resolved_path: Option<PathBuf>,
    pub executable:    bool,
    pub version:       Option<String>,
    pub issues:        Vec<String>,
}

/// A reference to a secret in the keychain (name only, never the value).
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct KeychainRef {
    pub name:     String,
    pub asset_id: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct McpServerEntry {
    pub id:        String,
    pub asset_id:  Option<String>,
    pub transport: McpTransport,
    pub env_refs:  Vec<KeychainRef>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub enum McpTransport {
    /// V1: each IDE points at its own local server binary.
    Stdio {
        command: PathBuf,
        args:    Vec<String>,
        cwd:     Option<PathBuf>,
    },
    // V2: IDEs point at the hub's unified endpoint instead of the binary directly.
    // See: docs/superpowers/specs/2026-05-04-ai-ide-hub-design.md §21.2
    // Http { url: String, headers: std::collections::HashMap<String, String> },
    // Sse  { url: String, headers: std::collections::HashMap<String, String> },
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct McpConfig {
    pub servers: Vec<McpServerEntry>,
    pub raw_json: Option<String>,
}

#[derive(Debug, Clone)]
pub enum InstallStrategy { Symlink, Copy, Auto }

pub trait IdeAdapter: Send + Sync {
    fn id(&self) -> &str;
    fn detect(&self) -> DetectionResult;

    // Asset install / uninstall
    fn install(
        &self,
        asset_id:    &str,
        kind:        AssetKind,
        source_path: &std::path::Path,
        strategy:    InstallStrategy,
        skills_dir:  &std::path::Path,
    ) -> Result<InstallReport, HubError>;

    fn uninstall(&self, asset_id: &str) -> Result<(), HubError>;
    fn list_installed(&self) -> Vec<InstalledRef>;
    fn supported_kinds(&self) -> &[AssetKind];
    fn install_path(&self, kind: AssetKind) -> PathBuf;
    fn supports_symlinks(&self) -> bool;
    fn adapt_asset(&self, content: &str, capabilities: &[String]) -> Result<AdaptedAsset, HubError>;

    // MCP config management (V1 scope — §6.6)
    fn mcp_config_path(&self) -> Option<PathBuf>;
    fn read_mcp_config(&self) -> Result<McpConfig, HubError>;
    fn write_mcp_server(&self, entry: &McpServerEntry) -> Result<(), HubError>;
    fn remove_mcp_server(&self, server_id: &str) -> Result<(), HubError>;
    fn list_mcp_servers(&self) -> Result<Vec<McpServerEntry>, HubError>;
    fn verify_mcp_binary(&self, entry: &McpServerEntry) -> Result<BinaryVerification, HubError>;
}
```

- [ ] **Step 4: Run test**

```bash
cargo test -p adapters -- lib::tests
```

- [ ] **Step 5: Commit**

```bash
git add src-tauri/crates/adapters/src/lib.rs
git commit -m "feat: IdeAdapter trait + McpTransport with V2 forward-compat stubs"
```

---

### Task 13: Autodetect Engine
<!-- model: sonnet-med -->
<!-- spec: §6.4 -->

**Files:**
- Create: `src-tauri/crates/adapters/src/detection.rs`

- [ ] **Step 1: Write failing test**

```rust
// src-tauri/crates/adapters/src/detection.rs
#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn detect_all_returns_one_entry_per_adapter() {
        let adapters: Vec<Box<dyn crate::IdeAdapter>> = vec![
            Box::new(crate::claude_code::ClaudeCodeAdapter::new()),
            Box::new(crate::codex::CodexAdapter::new()),
        ];
        let report = detect_all(&adapters).await;
        assert_eq!(report.len(), 2);
        assert!(report.iter().all(|r| !r.ide_id.is_empty()));
    }
}
```

- [ ] **Step 2: Implement**

```rust
// src-tauri/crates/adapters/src/detection.rs
use crate::{DetectionResult, IdeAdapter};
use tokio::task::JoinSet;

#[derive(Debug, serde::Serialize)]
pub struct IdeDetectionEntry {
    pub ide_id: String,
    pub result: DetectionResult,
}

pub async fn detect_all(adapters: &[Box<dyn IdeAdapter>]) -> Vec<IdeDetectionEntry> {
    let mut set = JoinSet::new();
    for adapter in adapters {
        let id = adapter.id().to_string();
        let result = adapter.detect();          // detect() is sync; run in thread pool
        set.spawn(async move {
            IdeDetectionEntry { ide_id: id, result }
        });
    }
    let mut results = Vec::new();
    while let Some(Ok(entry)) = set.join_next().await {
        results.push(entry);
    }
    results
}
```

- [ ] **Step 3: Run test and commit**

```bash
cargo test -p adapters -- detection
git add src-tauri/crates/adapters/src/detection.rs
git commit -m "feat: parallel IDE autodetect engine"
```

---

### Task 14: Claude Code Adapter
<!-- model: sonnet-high -->
<!-- spec: §6.1, §6.6.1 -->

**Files:**
- Create: `src-tauri/crates/adapters/src/claude_code.rs`

- [ ] **Step 1: Write failing tests**

```rust
// src-tauri/crates/adapters/src/claude_code.rs
#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn install_path_for_skill_is_under_claude_skills() {
        let adapter = ClaudeCodeAdapter::new();
        let path = adapter.install_path(shared::types::AssetKind::Skill);
        assert!(path.to_string_lossy().contains(".claude"));
    }

    #[test]
    fn mcp_config_path_is_json() {
        let adapter = ClaudeCodeAdapter::new();
        if let Some(p) = adapter.mcp_config_path() {
            assert!(p.extension().map_or(false, |e| e == "json"));
        }
    }

    #[test]
    fn install_skill_creates_symlink_within_skills_dir() {
        let tmp = TempDir::new().unwrap();
        let skills_dir = tmp.path().join(".claude").join("skills");
        std::fs::create_dir_all(&skills_dir).unwrap();
        let source = tmp.path().join("asset-store").join("my-skill");
        std::fs::create_dir_all(&source).unwrap();
        std::fs::write(source.join("SKILL.md"), b"# skill").unwrap();

        let adapter = ClaudeCodeAdapter::with_home(tmp.path().to_path_buf());
        let report = adapter.install(
            "my-skill",
            shared::types::AssetKind::Skill,
            &source,
            crate::InstallStrategy::Auto,
            &skills_dir,
        ).unwrap();
        assert!(report.install_path.exists() || report.install_path.is_symlink());
    }
}
```

- [ ] **Step 2: Implement**

```rust
// src-tauri/crates/adapters/src/claude_code.rs
use std::path::PathBuf;
use shared::{HubError, types::AssetKind};
use crate::{
    AdaptedAsset, BinaryVerification, DetectionResult, IdeAdapter,
    InstallReport, InstallStrategy, InstalledRef, McpConfig, McpServerEntry,
    install::{safe_copy, safe_symlink},
};

pub struct ClaudeCodeAdapter {
    home: PathBuf,
}

impl ClaudeCodeAdapter {
    pub fn new() -> Self {
        let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("/tmp"));
        Self { home }
    }

    pub fn with_home(home: PathBuf) -> Self { Self { home } }

    fn claude_dir(&self) -> PathBuf { self.home.join(".claude") }
}

impl IdeAdapter for ClaudeCodeAdapter {
    fn id(&self) -> &str { "claude-code" }

    fn detect(&self) -> DetectionResult {
        let path = self.claude_dir();
        DetectionResult {
            installed: path.exists(),
            version: None,  // Claude Code doesn't expose --version easily
            install_path: Some(path.clone()),
            config_path: Some(path.join("mcp_servers.json")),
            not_found_reason: if !path.exists() {
                Some(format!("~/.claude not found at {}", path.display()))
            } else { None },
        }
    }

    fn supported_kinds(&self) -> &[AssetKind] {
        &[AssetKind::Skill, AssetKind::PromptPack, AssetKind::McpServer,
          AssetKind::PolicyPack, AssetKind::AgentsMd, AssetKind::Script]
    }

    fn install_path(&self, kind: AssetKind) -> PathBuf {
        match kind {
            AssetKind::Skill       => self.claude_dir().join("skills"),
            AssetKind::PromptPack  => self.claude_dir().join("prompts"),
            AssetKind::PolicyPack  => self.claude_dir().join("policies"),
            AssetKind::AgentsMd    => self.claude_dir(),
            _                      => self.claude_dir().join("misc"),
        }
    }

    fn supports_symlinks(&self) -> bool { !cfg!(target_os = "windows") }

    fn install(
        &self,
        asset_id: &str,
        kind: AssetKind,
        source_path: &std::path::Path,
        strategy: InstallStrategy,
        skills_dir: &std::path::Path,
    ) -> Result<InstallReport, HubError> {
        let dest = self.install_path(kind).join(asset_id);
        let used_strategy = match strategy {
            InstallStrategy::Symlink => {
                safe_symlink(&dest, source_path, skills_dir)?;
                "symlink"
            }
            InstallStrategy::Copy => {
                safe_copy(&dest, source_path, skills_dir)?;
                "copy"
            }
            InstallStrategy::Auto => {
                if self.supports_symlinks() {
                    match safe_symlink(&dest, source_path, skills_dir) {
                        Ok(_) => "symlink",
                        Err(_) => {
                            safe_copy(&dest, source_path, skills_dir)?;
                            "copy"
                        }
                    }
                } else {
                    safe_copy(&dest, source_path, skills_dir)?;
                    "copy"
                }
            }
        };
        Ok(InstallReport {
            asset_id: asset_id.to_string(),
            target: self.id().to_string(),
            install_path: dest,
            install_strategy: used_strategy.to_string(),
            warnings: vec![],
        })
    }

    fn uninstall(&self, asset_id: &str) -> Result<(), HubError> {
        for kind in self.supported_kinds() {
            let path = self.install_path(kind.clone()).join(asset_id);
            if path.exists() || path.is_symlink() {
                if path.is_dir() && !path.is_symlink() {
                    std::fs::remove_dir_all(&path).map_err(HubError::Io)?;
                } else {
                    std::fs::remove_file(&path).map_err(HubError::Io)?;
                }
            }
        }
        Ok(())
    }

    fn list_installed(&self) -> Vec<InstalledRef> {
        let skills_dir = self.install_path(AssetKind::Skill);
        let mut refs = vec![];
        if let Ok(entries) = std::fs::read_dir(&skills_dir) {
            for entry in entries.flatten() {
                refs.push(InstalledRef {
                    asset_id: entry.file_name().to_string_lossy().to_string(),
                    install_path: entry.path(),
                    install_strategy: if entry.path().is_symlink() { "symlink" } else { "copy" }.to_string(),
                });
            }
        }
        refs
    }

    fn adapt_asset(&self, content: &str, _capabilities: &[String]) -> Result<AdaptedAsset, HubError> {
        // Claude Code is the native target — no transformation needed
        Ok(AdaptedAsset {
            content: content.to_string(),
            format: "SKILL.md".into(),
            capability_gaps: vec![],
        })
    }

    fn mcp_config_path(&self) -> Option<PathBuf> {
        Some(self.claude_dir().join("mcp_servers.json"))
    }

    fn read_mcp_config(&self) -> Result<McpConfig, HubError> {
        let path = self.mcp_config_path().unwrap();
        if !path.exists() {
            return Ok(McpConfig { servers: vec![], raw_json: None });
        }
        let raw = std::fs::read_to_string(&path).map_err(HubError::Io)?;
        let json: serde_json::Value = serde_json::from_str(&raw)
            .map_err(|e| HubError::McpConfigWriteFailed {
                ide: self.id().to_string(),
                detail: e.to_string(),
            })?;
        let servers = parse_claude_mcp_json(&json);
        Ok(McpConfig { servers, raw_json: Some(raw) })
    }

    fn write_mcp_server(&self, entry: &McpServerEntry) -> Result<(), HubError> {
        let path = self.mcp_config_path().unwrap();
        let mut json: serde_json::Value = if path.exists() {
            let raw = std::fs::read_to_string(&path).map_err(HubError::Io)?;
            serde_json::from_str(&raw).unwrap_or(serde_json::json!({}))
        } else {
            serde_json::json!({})
        };

        let servers = json["mcpServers"].as_object_mut()
            .ok_or_else(|| {
                json["mcpServers"] = serde_json::json!({});
                ()
            });
        let servers = json["mcpServers"].as_object_mut().unwrap();

        let McpTransport::Stdio { command, args, .. } = &entry.transport;
        servers.insert(entry.id.clone(), serde_json::json!({
            "command": command.display().to_string(),
            "args": args,
        }));

        // Atomic write: write to temp file then rename
        let tmp = path.with_extension("json.tmp");
        let out = serde_json::to_string_pretty(&json)
            .map_err(|e| HubError::McpConfigWriteFailed {
                ide: self.id().to_string(), detail: e.to_string(),
            })?;
        std::fs::write(&tmp, out).map_err(HubError::Io)?;
        std::fs::rename(&tmp, &path).map_err(HubError::Io)?;
        Ok(())
    }

    fn remove_mcp_server(&self, server_id: &str) -> Result<(), HubError> {
        let path = self.mcp_config_path().unwrap();
        if !path.exists() { return Ok(()); }
        let raw = std::fs::read_to_string(&path).map_err(HubError::Io)?;
        let mut json: serde_json::Value = serde_json::from_str(&raw)
            .map_err(|e| HubError::McpConfigWriteFailed { ide: self.id().into(), detail: e.to_string() })?;
        if let Some(obj) = json["mcpServers"].as_object_mut() {
            obj.remove(server_id);
        }
        let tmp = path.with_extension("json.tmp");
        std::fs::write(&tmp, serde_json::to_string_pretty(&json).unwrap()).map_err(HubError::Io)?;
        std::fs::rename(&tmp, &path).map_err(HubError::Io)?;
        Ok(())
    }

    fn list_mcp_servers(&self) -> Result<Vec<McpServerEntry>, HubError> {
        Ok(self.read_mcp_config()?.servers)
    }

    fn verify_mcp_binary(&self, entry: &McpServerEntry) -> Result<BinaryVerification, HubError> {
        let McpTransport::Stdio { command, .. } = &entry.transport;
        let resolved = which::which(command).ok().map(|p| p.into());
        let executable = resolved.as_ref().map_or(false, |p: &PathBuf| {
            p.metadata().map_or(false, |m| !m.permissions().readonly())
        });
        let mut issues = vec![];
        if resolved.is_none() {
            issues.push(format!("binary '{}' not found in PATH", command.display()));
        }
        Ok(BinaryVerification { resolved_path: resolved, executable, version: None, issues })
    }
}

fn parse_claude_mcp_json(json: &serde_json::Value) -> Vec<McpServerEntry> {
    let mut servers = vec![];
    if let Some(obj) = json["mcpServers"].as_object() {
        for (id, val) in obj {
            let cmd = val["command"].as_str().unwrap_or("").into();
            let args = val["args"].as_array()
                .map(|a| a.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect())
                .unwrap_or_default();
            servers.push(McpServerEntry {
                id: id.clone(),
                asset_id: None,
                transport: McpTransport::Stdio { command: cmd, args, cwd: None },
                env_refs: vec![],
            });
        }
    }
    servers
}
```

Add `which = "4"` and `dirs = "5"` to `adapters/Cargo.toml`.

- [ ] **Step 3: Run tests**

```bash
cargo test -p adapters -- claude_code
```

- [ ] **Step 4: Commit**

```bash
git add src-tauri/crates/adapters/src/claude_code.rs
git commit -m "feat: Claude Code adapter (install + MCP config r/w)"
```

---

### Task 15: VS Code Copilot Adapter
<!-- model: sonnet-high -->
<!-- spec: §6.1, §6.6.1 -->

**Files:**
- Create: `src-tauri/crates/adapters/src/vscode_copilot.rs`

The VS Code Copilot adapter follows the same structure as `ClaudeCodeAdapter` with three differences:

1. **Skill format**: installs to `.github/copilot-instructions.md` (workspace) or `~/.vscode/prompts/` (user scope); no SKILL.md — strips Claude-specific directives.
2. **MCP config**: two config files — workspace `.vscode/mcp.json` and user `~/.vscode/mcp.json`; workspace takes precedence. JSON structure is `{ "servers": { "<id>": { "type": "stdio", "command": "...", "args": [...] } } }`.
3. **Skills dir**: must resolve both workspace and user paths dynamically.

