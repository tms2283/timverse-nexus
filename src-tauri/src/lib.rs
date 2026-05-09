// AI IDE Hub — Tauri 2 backend entry point.
//
// Phase 0 status:
// - Foundation types: HubError, Config, IdeAdapter, MarketplaceSource trait — DONE
// - tracing logs to {data_local_dir}/ai-ide-hub/logs/hub.log         — DONE
// - read_config / write_config / detect_ides                         — IMPLEMENTED
// - All other commands are stubs returning sensible defaults so the
//   frontend wires up cleanly. Each stub logs its name so you can see
//   activity in the log file as you wire UI to each phase.

mod config;
mod error;
mod ides;
mod install;
mod library;
mod marketplace;

use std::collections::HashMap;
use std::path::PathBuf;

use error::{ConflictInfo, HubError};

// ─── Logging setup ───────────────────────────────────────────────────────────

/// Returns the guard whose lifetime determines how long async logging keeps flushing.
/// Caller (run()) MUST keep this alive for the duration of the program.
fn init_tracing() -> tracing_appender::non_blocking::WorkerGuard {
    let log_dir: PathBuf = dirs::data_local_dir()
        .or_else(dirs::data_dir)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("ai-ide-hub")
        .join("logs");
    let _ = std::fs::create_dir_all(&log_dir);

    let file_appender = tracing_appender::rolling::daily(&log_dir, "hub.log");
    let (file_writer, guard) = tracing_appender::non_blocking(file_appender);

    use tracing_subscriber::{fmt, prelude::*, EnvFilter};

    let env_filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("info,ai_ide_hub_lib=debug"));

    tracing_subscriber::registry()
        .with(env_filter)
        .with(fmt::layer().with_writer(file_writer).with_ansi(false))
        .with(fmt::layer().with_writer(std::io::stdout))
        .init();

    tracing::info!(log_dir = %log_dir.display(), "tracing initialized");
    guard
}

// ─── Phase 1 commands: Config + IDE Detection ────────────────────────────────

#[tauri::command]
#[tracing::instrument]
fn read_config() -> Result<config::Config, HubError> {
    let path = config::config_path()?;
    config::read_config_from_path(&path)
}

#[tauri::command]
#[tracing::instrument(skip(cfg))]
fn write_config(cfg: config::Config) -> Result<(), HubError> {
    let path = config::config_path()?;
    config::write_config_to_path(&path, &cfg)
}

#[tauri::command]
#[tracing::instrument(skip(ide_overrides, custom_ides))]
fn detect_ides(
    ide_overrides: HashMap<String, String>,
    custom_ides: Vec<config::CustomIde>,
) -> Vec<ides::DetectedIde> {
    ides::detect(&ide_overrides, &custom_ides)
}

// ─── Phase 2 commands: Library ───────────────────────────────────────────────

#[tauri::command]
#[tracing::instrument]
fn scan_library(library_path: String) -> Result<Vec<library::SkillMeta>, HubError> {
    library::scan(std::path::Path::new(&library_path))
}

#[tauri::command]
#[tracing::instrument]
fn read_skill(skill_path: String) -> Result<library::SkillDetail, HubError> {
    library::read_detail(std::path::Path::new(&skill_path))
}

#[tauri::command]
#[tracing::instrument(skip(content))]
fn write_skill(skill_path: String, content: String) -> Result<(), HubError> {
    let path = std::path::Path::new(&skill_path);
    let skill_md = if path.is_dir() {
        path.join("SKILL.md")
    } else {
        path.to_path_buf()
    };
    if let Some(parent) = skill_md.parent() {
        std::fs::create_dir_all(parent)?;
    }
    std::fs::write(&skill_md, content)?;
    Ok(())
}

#[tauri::command]
#[tracing::instrument]
fn add_asset(skill_path: String, src_path: String) -> Result<String, HubError> {
    let dest = library::add_asset_to_skill(
        std::path::Path::new(&skill_path),
        std::path::Path::new(&src_path),
    )?;
    Ok(dest.to_string_lossy().into_owned())
}

#[tauri::command]
#[tracing::instrument]
fn validate_skill(skill_path: String) -> Result<library::ValidationResult, HubError> {
    Ok(library::validate(std::path::Path::new(&skill_path)))
}

// ─── Phase 4 commands: Install Matrix ────────────────────────────────────────

#[tauri::command]
#[tracing::instrument]
fn get_install_status(library_path: String, ide_ids: Vec<String>) -> Result<Vec<install::InstallStatusEntry>, HubError> {
    let _ = (library_path, ide_ids);
    Ok(vec![])
}

#[tauri::command]
#[tracing::instrument]
fn install_skill(
    skill_path: String,
    ide_install_path: String,
    rename_to: Option<String>,
) -> Result<Option<ConflictInfo>, HubError> {
    let _ = (skill_path, ide_install_path, rename_to);
    Ok(None)
}

#[tauri::command]
#[tracing::instrument]
fn enable_skill(skill_name: String, ide_install_path: String) -> Result<(), HubError> {
    let _ = (skill_name, ide_install_path);
    Ok(())
}

#[tauri::command]
#[tracing::instrument]
fn disable_skill(skill_name: String, ide_install_path: String) -> Result<(), HubError> {
    let _ = (skill_name, ide_install_path);
    Ok(())
}

#[tauri::command]
#[tracing::instrument]
fn sync_all(scenario_name: String) -> Result<Option<ConflictInfo>, HubError> {
    let _ = scenario_name;
    Ok(None)
}

// ─── Phase 5 commands: Marketplace ───────────────────────────────────────────

#[tauri::command]
#[tracing::instrument]
async fn fetch_marketplace(source_id: String) -> Result<Vec<marketplace::MarketplaceSkill>, HubError> {
    let cfg_path = config::config_path()?;
    let cfg = config::read_config_from_path(&cfg_path)?;
    let source_cfg = cfg
        .marketplace_sources
        .iter()
        .find(|s| s.id == source_id)
        .ok_or_else(|| HubError::NotFound(format!("marketplace source: {source_id}")))?;
    let source = marketplace::build_source(source_cfg)
        .ok_or_else(|| HubError::Other(format!("unknown source type: {}", source_cfg.source_type)))?;
    source.list_skills().await
}

#[tauri::command]
#[tracing::instrument]
async fn fetch_skill_preview(source_id: String, skill_path: String) -> Result<String, HubError> {
    let cfg_path = config::config_path()?;
    let cfg = config::read_config_from_path(&cfg_path)?;
    let source_cfg = cfg
        .marketplace_sources
        .iter()
        .find(|s| s.id == source_id)
        .ok_or_else(|| HubError::NotFound(format!("marketplace source: {source_id}")))?;
    let source = marketplace::build_source(source_cfg)
        .ok_or_else(|| HubError::Other(format!("unknown source type: {}", source_cfg.source_type)))?;
    source.fetch_preview(&skill_path).await
}

#[tauri::command]
#[tracing::instrument]
async fn download_skill(source_id: String, skill_path: String) -> Result<(), HubError> {
    let _ = (source_id, skill_path);
    Ok(())
}

#[tauri::command]
#[tracing::instrument]
async fn import_from_url(url: String) -> Result<String, HubError> {
    let _ = url;
    Err(HubError::NotFound("import_from_url not implemented yet".to_string()))
}

// ─── Phase 3 commands: Scenarios ─────────────────────────────────────────────

#[tauri::command]
#[tracing::instrument]
fn list_scenarios() -> Result<Vec<String>, HubError> {
    let cfg = config::read_config_from_path(&config::config_path()?)?;
    Ok(cfg.scenarios.into_keys().collect())
}

#[tauri::command]
#[tracing::instrument]
fn create_scenario(name: String) -> Result<(), HubError> {
    let path = config::config_path()?;
    let mut cfg = config::read_config_from_path(&path)?;
    cfg.scenarios.entry(name).or_insert(Some(vec![]));
    config::write_config_to_path(&path, &cfg)
}

#[tauri::command]
#[tracing::instrument]
fn rename_scenario(old_name: String, new_name: String) -> Result<(), HubError> {
    let path = config::config_path()?;
    let mut cfg = config::read_config_from_path(&path)?;
    if let Some(skills) = cfg.scenarios.remove(&old_name) {
        cfg.scenarios.insert(new_name, skills);
    }
    config::write_config_to_path(&path, &cfg)
}

#[tauri::command]
#[tracing::instrument]
fn delete_scenario(name: String) -> Result<(), HubError> {
    if name == "All Skills" {
        return Err(HubError::Other("cannot delete the default scenario".into()));
    }
    let path = config::config_path()?;
    let mut cfg = config::read_config_from_path(&path)?;
    cfg.scenarios.remove(&name);
    config::write_config_to_path(&path, &cfg)
}

#[tauri::command]
#[tracing::instrument]
fn add_to_scenario(skill_name: String, scenario: String) -> Result<(), HubError> {
    let path = config::config_path()?;
    let mut cfg = config::read_config_from_path(&path)?;
    if let Some(Some(list)) = cfg.scenarios.get_mut(&scenario) {
        if !list.contains(&skill_name) {
            list.push(skill_name);
        }
    }
    config::write_config_to_path(&path, &cfg)
}

#[tauri::command]
#[tracing::instrument]
fn remove_from_scenario(skill_name: String, scenario: String) -> Result<(), HubError> {
    let path = config::config_path()?;
    let mut cfg = config::read_config_from_path(&path)?;
    if let Some(Some(list)) = cfg.scenarios.get_mut(&scenario) {
        list.retain(|s| s != &skill_name);
    }
    config::write_config_to_path(&path, &cfg)
}

#[tauri::command]
#[tracing::instrument]
fn set_active_scenario(name: String) -> Result<(), HubError> {
    let path = config::config_path()?;
    let mut cfg = config::read_config_from_path(&path)?;
    cfg.settings.default_scenario = name;
    config::write_config_to_path(&path, &cfg)
}

// ─── Phase 6 commands: Project Workspaces ────────────────────────────────────

#[tauri::command]
#[tracing::instrument]
fn list_projects() -> Result<Vec<serde_json::Value>, HubError> {
    Ok(vec![])
}

#[tauri::command]
#[tracing::instrument]
fn add_project(path: String) -> Result<(), HubError> {
    let _ = path;
    Ok(())
}

#[tauri::command]
#[tracing::instrument]
fn remove_project(path: String) -> Result<(), HubError> {
    let _ = path;
    Ok(())
}

#[tauri::command]
#[tracing::instrument]
fn pull_to_project(skill_path: String, project_path: String) -> Result<(), HubError> {
    let _ = (skill_path, project_path);
    Ok(())
}

#[tauri::command]
#[tracing::instrument]
fn push_to_library(skill_path: String, project_path: String) -> Result<(), HubError> {
    let _ = (skill_path, project_path);
    Ok(())
}

// ─── Phase 7 commands: Migration / Export ────────────────────────────────────

#[tauri::command]
#[tracing::instrument]
fn check_skills_manager() -> Result<Option<String>, HubError> {
    let candidates: Vec<PathBuf> = vec![
        dirs::data_local_dir()
            .unwrap_or_default()
            .join("Programs")
            .join("skills-manager"),
        dirs::home_dir()
            .unwrap_or_default()
            .join(".skills-manager"),
    ];
    Ok(candidates
        .into_iter()
        .find(|p| p.exists())
        .map(|p| p.to_string_lossy().into_owned()))
}

#[tauri::command]
#[tracing::instrument]
fn import_skills_manager(sm_path: String) -> Result<u32, HubError> {
    let _ = sm_path;
    Ok(0)
}

#[tauri::command]
#[tracing::instrument]
fn export_library_zip(dest_path: String) -> Result<(), HubError> {
    let _ = dest_path;
    Ok(())
}

// ─── App entry point ─────────────────────────────────────────────────────────

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Held for the lifetime of run() — drop happens last so logs flush cleanly.
    let _log_guard = init_tracing();

    tracing::info!(version = env!("CARGO_PKG_VERSION"), "AI IDE Hub starting");

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            // Phase 1
            read_config,
            write_config,
            detect_ides,
            // Phase 2
            scan_library,
            read_skill,
            write_skill,
            add_asset,
            validate_skill,
            // Phase 3
            list_scenarios,
            create_scenario,
            rename_scenario,
            delete_scenario,
            add_to_scenario,
            remove_from_scenario,
            set_active_scenario,
            // Phase 4
            get_install_status,
            install_skill,
            enable_skill,
            disable_skill,
            sync_all,
            // Phase 5
            fetch_marketplace,
            fetch_skill_preview,
            download_skill,
            import_from_url,
            // Phase 6
            list_projects,
            add_project,
            remove_project,
            pull_to_project,
            push_to_library,
            // Phase 7
            check_skills_manager,
            import_skills_manager,
            export_library_zip,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
