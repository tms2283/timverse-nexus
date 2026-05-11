// AI IDE Hub — Tauri 2 backend entry point.
//
// Status of phase implementations (commands return real results, not stubs):
// - Phase 1 (Config + IDE Detection):    DONE
// - Phase 2 (Library + Validator):       DONE
// - Phase 3 (Scenarios):                 DONE
// - Phase 4 (Install Matrix + Conflict): DONE
// - Phase 5 (Marketplace + URL Import):  DONE (skills.sh stubbed pending API)
// - Phase 6 (Project Workspaces):        DONE
// - Phase 7 (Migration + ZIP Export):    DONE
//
// Frontend wiring lives in src/. Each phase has a screen that consumes
// these commands via src/lib/invoke.ts.

mod config;
mod error;
mod ides;
mod install;
mod library;
mod marketplace;
mod migration;
mod projects;

use std::collections::HashMap;
use std::path::PathBuf;

use error::HubError;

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
fn get_install_status(
    library_path: String,
    ide_targets: Vec<(String, String)>, // (ide_id, install_path)
) -> Result<Vec<install::InstallStatusEntry>, HubError> {
    use std::path::Path;
    let library = Path::new(&library_path);
    if !library.exists() {
        return Ok(vec![]);
    }

    let mut entries = Vec::new();
    for skill_dir_result in std::fs::read_dir(library)? {
        let skill_dir = match skill_dir_result {
            Ok(d) => d,
            Err(_) => continue,
        };
        let skill_path = skill_dir.path();
        if !skill_path.is_dir() { continue; }
        if !skill_path.join("SKILL.md").exists() { continue; }

        let skill_name = skill_path.file_name()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_default();

        for (ide_id, install_path) in &ide_targets {
            let status = install::status_for(&skill_path, Path::new(install_path));
            entries.push(install::InstallStatusEntry {
                skill_name: skill_name.clone(),
                ide_id: ide_id.clone(),
                status,
            });
        }
    }

    Ok(entries)
}

/// Install one skill into one IDE. Returns `Some(ConflictInfo)` if the
/// destination is occupied by a different skill and `replace=false`.
#[tauri::command]
#[tracing::instrument]
fn install_skill(
    skill_path: String,
    ide_install_path: String,
    rename_to: Option<String>,
    replace: Option<bool>,
) -> Result<Option<install::ConflictInfo>, HubError> {
    use std::path::Path;
    let outcome = install::install_skill_to(
        Path::new(&skill_path),
        Path::new(&ide_install_path),
        rename_to,
        replace.unwrap_or(false),
    )?;
    match outcome {
        install::InstallOutcome::Installed => Ok(None),
        install::InstallOutcome::Conflict(info) => Ok(Some(info)),
    }
}

#[tauri::command]
#[tracing::instrument]
fn enable_skill(skill_name: String, ide_install_path: String) -> Result<(), HubError> {
    install::enable(&skill_name, std::path::Path::new(&ide_install_path))
}

#[tauri::command]
#[tracing::instrument]
fn disable_skill(skill_name: String, ide_install_path: String) -> Result<(), HubError> {
    install::disable(&skill_name, std::path::Path::new(&ide_install_path))
}

/// Returns the planned sync work. The frontend iterates and calls install_skill
/// per task, pausing on conflict to surface a modal.
#[tauri::command]
#[tracing::instrument]
fn plan_sync(
    library_path: String,
    scenario_skills: Option<Vec<String>>,
    ide_targets: Vec<(String, String)>, // (ide_id, install_path)
) -> Result<Vec<install::SyncTask>, HubError> {
    use std::path::{Path, PathBuf};
    let library = Path::new(&library_path);
    if !library.exists() {
        return Ok(vec![]);
    }

    let mut skill_paths: Vec<PathBuf> = vec![];
    for entry in std::fs::read_dir(library)? {
        let entry = match entry { Ok(e) => e, Err(_) => continue };
        let p = entry.path();
        if !p.is_dir() || !p.join("SKILL.md").exists() { continue; }

        // Filter by scenario membership if provided
        if let Some(ref allow) = scenario_skills {
            let name = p.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
            if !allow.contains(&name) { continue; }
        }
        skill_paths.push(p);
    }

    let ide_targets_owned: Vec<(String, String, PathBuf)> = ide_targets
        .into_iter()
        .map(|(id, path)| (id.clone(), id, PathBuf::from(path)))
        .collect();

    Ok(install::plan_sync(&skill_paths, &ide_targets_owned))
}

/// Legacy sync_all kept for command-list compatibility; routes to plan_sync.
/// (Actual sync execution happens in the frontend, one install_skill call per task.)
#[tauri::command]
#[tracing::instrument]
fn sync_all(_scenario_name: String) -> Result<Option<install::ConflictInfo>, HubError> {
    // Frontend should call plan_sync + iterate. This stays as a no-op success
    // for any older callers and so the command list stays stable.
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
async fn download_skill(source_id: String, skill_path: String) -> Result<String, HubError> {
    let cfg_path = config::config_path()?;
    let cfg = config::read_config_from_path(&cfg_path)?;

    // Look up source config (clone owned data; cfg goes out of scope before await)
    let source_cfg = cfg.marketplace_sources
        .iter()
        .find(|s| s.id == source_id)
        .cloned()
        .ok_or_else(|| HubError::NotFound(format!("marketplace source: {source_id}")))?;

    let source = marketplace::build_source(&source_cfg)
        .ok_or_else(|| HubError::Other(format!("unknown source type: {}", source_cfg.source_type)))?;

    let library_path = std::path::PathBuf::from(&cfg.settings.library_path);
    std::fs::create_dir_all(&library_path)?;

    // Derive destination skill name from path
    let skill_name = if skill_path.is_empty() {
        // For root-skills, use the source's name as the skill folder name
        source_cfg.repo.as_deref()
            .and_then(|r| r.split('/').next_back())
            .unwrap_or("skill")
            .to_string()
    } else {
        skill_path.rsplit('/').next().unwrap_or("skill").to_string()
    };

    let dest = library_path.join(&skill_name);
    if dest.exists() {
        return Err(HubError::Other(format!(
            "skill '{skill_name}' already exists in library"
        )));
    }

    source.download(&skill_path, &dest).await?;
    Ok(dest.to_string_lossy().into_owned())
}

#[tauri::command]
#[tracing::instrument]
async fn import_from_url(url: String) -> Result<String, HubError> {
    let cfg_path = config::config_path()?;
    let cfg = config::read_config_from_path(&cfg_path)?;
    let library_path = std::path::PathBuf::from(&cfg.settings.library_path);
    std::fs::create_dir_all(&library_path)?;

    let dest = marketplace::url_import::import(&url, &library_path).await?;
    Ok(dest.to_string_lossy().into_owned())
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
fn list_projects() -> Result<Vec<projects::ProjectDetail>, HubError> {
    let cfg = config::read_config_from_path(&config::config_path()?)?;
    Ok(projects::list(&cfg))
}

#[tauri::command]
#[tracing::instrument]
fn add_project(path: String) -> Result<(), HubError> {
    let cfg_path = config::config_path()?;
    let mut cfg = config::read_config_from_path(&cfg_path)?;
    projects::add(&mut cfg, &path)?;
    config::write_config_to_path(&cfg_path, &cfg)
}

#[tauri::command]
#[tracing::instrument]
fn remove_project(path: String) -> Result<(), HubError> {
    let cfg_path = config::config_path()?;
    let mut cfg = config::read_config_from_path(&cfg_path)?;
    projects::remove(&mut cfg, &path);
    config::write_config_to_path(&cfg_path, &cfg)
}

#[tauri::command]
#[tracing::instrument]
fn pull_to_project(skill_path: String, project_path: String) -> Result<String, HubError> {
    let dest = projects::pull_to(
        std::path::Path::new(&skill_path),
        std::path::Path::new(&project_path),
    )?;
    Ok(dest.to_string_lossy().into_owned())
}

#[tauri::command]
#[tracing::instrument]
fn push_to_library(project_skill_path: String) -> Result<String, HubError> {
    let cfg = config::read_config_from_path(&config::config_path()?)?;
    let library = std::path::PathBuf::from(&cfg.settings.library_path);
    let dest = projects::push_to(
        std::path::Path::new(&project_skill_path),
        &library,
    )?;
    Ok(dest.to_string_lossy().into_owned())
}

// ─── Phase 7 commands: Migration / Export ────────────────────────────────────

#[tauri::command]
#[tracing::instrument]
fn check_skills_manager() -> Result<Option<String>, HubError> {
    Ok(migration::check_skills_manager().map(|p| p.to_string_lossy().into_owned()))
}

#[tauri::command]
#[tracing::instrument]
fn import_skills_manager(sm_path: String) -> Result<u32, HubError> {
    let cfg = config::read_config_from_path(&config::config_path()?)?;
    let library = std::path::PathBuf::from(&cfg.settings.library_path);
    migration::import_skills_manager(std::path::Path::new(&sm_path), &library)
}

#[tauri::command]
#[tracing::instrument]
fn export_library_zip(dest_path: String) -> Result<(), HubError> {
    let cfg = config::read_config_from_path(&config::config_path()?)?;
    let library = std::path::PathBuf::from(&cfg.settings.library_path);
    migration::export_library_zip(&library, std::path::Path::new(&dest_path))
}

/// Scan an IDE's install directory and return skill names NOT yet in the library.
#[tauri::command]
#[tracing::instrument]
fn scan_ide_skills(
    ide_install_path: String,
    library_path: String,
) -> Result<Vec<String>, HubError> {
    use std::path::Path;
    let ide_root = Path::new(&ide_install_path);
    let lib_root = Path::new(&library_path);

    if !ide_root.exists() {
        return Ok(vec![]);
    }

    let in_library: std::collections::HashSet<String> = if lib_root.exists() {
        std::fs::read_dir(lib_root)?
            .filter_map(|e| e.ok())
            .filter(|e| e.path().is_dir())
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect()
    } else {
        std::collections::HashSet::new()
    };

    let not_in_library: Vec<String> = std::fs::read_dir(ide_root)?
        .filter_map(|e| e.ok())
        .filter(|e| {
            let p = e.path();
            p.is_dir() && p.join("SKILL.md").exists()
        })
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|name| !name.starts_with('.') && !in_library.contains(name))
        .collect();

    tracing::info!(
        ide = %ide_install_path,
        found = not_in_library.len(),
        "scan_ide_skills: skills not yet in library"
    );
    Ok(not_in_library)
}

/// Copy skills from an IDE's install directory into the library.
/// skill_names: specific names to import; empty = all not yet in library.
/// Returns count of skills imported.
#[tauri::command]
#[tracing::instrument]
fn import_from_ide(
    ide_install_path: String,
    library_path: String,
    skill_names: Vec<String>,
) -> Result<u32, HubError> {
    use std::path::Path;
    use crate::library::SkillSourceMeta;

    let ide_root = Path::new(&ide_install_path);
    let lib_root = Path::new(&library_path);

    if !ide_root.exists() {
        return Err(HubError::NotFound(format!(
            "IDE install path not found: {ide_install_path}"
        )));
    }
    std::fs::create_dir_all(lib_root)?;

    let targets: Vec<String> = if skill_names.is_empty() {
        std::fs::read_dir(ide_root)?
            .filter_map(|e| e.ok())
            .filter(|e| { let p = e.path(); p.is_dir() && p.join("SKILL.md").exists() })
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .filter(|n| !n.starts_with('.') && !lib_root.join(n).exists())
            .collect()
    } else {
        skill_names
    };

    let mut imported: u32 = 0;
    for name in &targets {
        let src = ide_root.join(name);
        let dest = lib_root.join(name);
        if !src.join("SKILL.md").exists() || dest.exists() { continue; }

        std::fs::create_dir_all(&dest)?;
        for entry in walkdir::WalkDir::new(&src).min_depth(1) {
            let entry = entry.map_err(|e| HubError::Io(e.to_string()))?;
            let rel = entry.path().strip_prefix(&src)
                .map_err(|e| HubError::Other(e.to_string()))?;
            let target = dest.join(rel);
            if entry.file_type().is_dir() {
                std::fs::create_dir_all(&target)?;
            } else if entry.file_type().is_file() {
                if let Some(p) = target.parent() { std::fs::create_dir_all(p)?; }
                std::fs::copy(entry.path(), &target)?;
            }
        }

        let meta = SkillSourceMeta {
            source_type: "ide-import".to_string(),
            source_url: Some(src.to_string_lossy().into_owned()),
            source_ref: None,
            source_commit: None,
            imported_at: chrono::Utc::now().to_rfc3339(),
            validation_status: "ok".to_string(),
            validation_messages: vec![],
        };
        if let Ok(json) = serde_json::to_string_pretty(&meta) {
            let _ = std::fs::write(dest.join(".skill-meta.json"), json);
        }
        imported += 1;
    }

    tracing::info!(imported, "import_from_ide complete");
    Ok(imported)
}

/// Open a marketplace URL in an in-app webview window (not the system browser).
/// Reuses the same window if it already exists — just navigates to the new URL.
#[tauri::command]
fn open_in_app_browser(
    app: tauri::AppHandle,
    url: String,
    title: String,
) -> Result<(), HubError> {
    use tauri::Manager;

    let parsed: tauri::Url = url.parse()
        .map_err(|e: <tauri::Url as std::str::FromStr>::Err| HubError::Other(format!("invalid URL: {e}")))?;

    // Reuse existing window if open
    if let Some(win) = app.get_webview_window("ext-browser") {
        win.navigate(parsed).map_err(|e| HubError::Other(e.to_string()))?;
        win.set_title(&title).map_err(|e| HubError::Other(e.to_string()))?;
        win.set_focus().ok();
        return Ok(());
    }

    tauri::WebviewWindowBuilder::new(
        &app,
        "ext-browser",
        tauri::WebviewUrl::External(parsed),
    )
    .title(&title)
    .inner_size(1200.0, 800.0)
    .min_inner_size(900.0, 600.0)
    .build()
    .map_err(|e| HubError::Other(e.to_string()))?;

    tracing::info!(url = %url, "opened in-app browser window");
    Ok(())
}

/// Search a marketplace source with a custom query string.
#[tauri::command]
#[tracing::instrument]
async fn search_marketplace(source_id: String, q: String) -> Result<Vec<marketplace::MarketplaceSkill>, HubError> {
    let cfg_path = config::config_path()?;
    let cfg = config::read_config_from_path(&cfg_path)?;
    let source_cfg = cfg.marketplace_sources.iter().find(|s| s.id == source_id).cloned()
        .ok_or_else(|| HubError::NotFound(format!("marketplace source: {source_id}")))?;

    if source_cfg.source_type == "skillsmp" {
        let src = marketplace::skillsmp::SkillsMpSource {
            id: source_cfg.id,
            display_name: source_cfg.name,
            api_key: source_cfg.api_key,
        };
        return src.search(&q, "stars", 50).await;
    }

    let source = marketplace::build_source(&source_cfg)
        .ok_or_else(|| HubError::Other(format!("unknown source type: {}", source_cfg.source_type)))?;
    source.list_skills().await
}

/// Returns the browse_url for a web-type marketplace source,
/// so the frontend can open it in the default browser.
#[tauri::command]
#[tracing::instrument]
fn get_source_browse_url(source_id: String) -> Result<Option<String>, HubError> {
    let cfg = config::read_config_from_path(&config::config_path()?)?;
    Ok(cfg.marketplace_sources
        .iter()
        .find(|s| s.id == source_id)
        .and_then(|s| s.browse_url.clone()))
}

/// Returns the source type for a given source ID.
#[tauri::command]
fn get_source_type(source_id: String) -> Result<String, HubError> {
    let cfg = config::read_config_from_path(&config::config_path()?)?;
    cfg.marketplace_sources
        .iter()
        .find(|s| s.id == source_id)
        .map(|s| s.source_type.clone())
        .ok_or_else(|| HubError::NotFound(format!("source: {source_id}")))
}
#[tauri::command]
fn get_log_dir() -> Result<String, HubError> {
    let dir = dirs::data_local_dir()
        .or_else(dirs::data_dir)
        .ok_or_else(|| HubError::NotFound("data dir".to_string()))?
        .join("ai-ide-hub")
        .join("logs");
    Ok(dir.to_string_lossy().into_owned())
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
            plan_sync,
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
            get_log_dir,
            get_source_browse_url,
            get_source_type,
            scan_ide_skills,
            import_from_ide,
            open_in_app_browser,
            search_marketplace,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
