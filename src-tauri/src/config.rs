use std::{collections::HashMap, path::PathBuf};
use serde::{Deserialize, Serialize};
use crate::error::HubError;

// ─── Config structs (mirrors src/types/index.ts) ─────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Config {
    pub settings: AppSettings,
    pub scenarios: HashMap<String, Option<Vec<String>>>,
    pub marketplace_sources: Vec<MarketplaceSourceConfig>,
    pub migration_skipped: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub library_path: String,
    pub theme: String,
    pub default_scenario: String,
    pub ide_overrides: HashMap<String, String>,
    /// Custom (user-defined) IDEs not in the built-in adapter list.
    /// `#[serde(default)]` so old configs without this field still load.
    #[serde(default)]
    pub custom_ides: Vec<CustomIde>,
    pub projects: Vec<ProjectEntry>,
}

/// User-added IDE. The user supplies the install path directly (no
/// candidate-path probing); detection just checks if the path exists.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomIde {
    pub id: String,            // user-supplied unique id (slug)
    pub name: String,          // display name
    pub install_path: String,  // exact path skills get copied into
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketplaceSourceConfig {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub source_type: String,
    pub enabled: bool,
    pub repo: Option<String>,
    pub branch: Option<String>,
    /// For "web" type sources: the URL to open in a browser.
    #[serde(default)]
    pub browse_url: Option<String>,
    /// Optional API key (e.g. SkillsMP authenticated tier).
    /// Never required — anonymous access always works.
    #[serde(default)]
    pub api_key: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectEntry {
    pub name: String,
    pub path: String,
    pub registered_at: String,
}

// ─── Defaults ────────────────────────────────────────────────────────────────

impl Default for Config {
    fn default() -> Self {
        let library_path = dirs::home_dir()
            .unwrap_or_default()
            .join("ai-skills")
            .to_string_lossy()
            .into_owned();

        let mut scenarios = HashMap::new();
        scenarios.insert("All Skills".to_string(), None);

        Config {
            settings: AppSettings {
                library_path,
                theme: "system".to_string(),
                default_scenario: "All Skills".to_string(),
                ide_overrides: HashMap::new(),
                custom_ides: vec![],
                projects: vec![],
            },
            scenarios,
            marketplace_sources: vec![
                MarketplaceSourceConfig {
                    id: "skillsmp".to_string(),
                    name: "SkillsMP".to_string(),
                    source_type: "skillsmp".to_string(),
                    enabled: true,
                    repo: None,
                    branch: None,
                    browse_url: Some("https://skillsmp.com".to_string()),
                    api_key: None,
                },
                MarketplaceSourceConfig {
                    id: "skillmarket-live".to_string(),
                    name: "SkillMarket.live".to_string(),
                    source_type: "web".to_string(),
                    enabled: true,
                    repo: None,
                    branch: None,
                    browse_url: Some("https://skillmarket.live".to_string()),
                    api_key: None,
                },
                MarketplaceSourceConfig {
                    id: "claudemarketplaces".to_string(),
                    name: "ClaudeMarketplaces.com".to_string(),
                    source_type: "web".to_string(),
                    enabled: true,
                    repo: None,
                    branch: None,
                    browse_url: Some("https://claudemarketplaces.com".to_string()),
                    api_key: None,
                },
                MarketplaceSourceConfig {
                    id: "skillgate".to_string(),
                    name: "Skillgate".to_string(),
                    source_type: "web".to_string(),
                    enabled: true,
                    repo: None,
                    branch: None,
                    browse_url: Some("https://skillgate.io".to_string()),
                    api_key: None,
                },
                MarketplaceSourceConfig {
                    id: "skillssh".to_string(),
                    name: "skills.sh".to_string(),
                    source_type: "web".to_string(),
                    enabled: true,
                    repo: None,
                    branch: None,
                    browse_url: Some("https://skills.sh".to_string()),
                    api_key: None,
                },
                MarketplaceSourceConfig {
                    id: "anthropic-public".to_string(),
                    name: "Anthropic Public".to_string(),
                    source_type: "github".to_string(),
                    enabled: true,
                    repo: Some("anthropics/claude-skills".to_string()),
                    branch: Some("main".to_string()),
                    browse_url: None,
                    api_key: None,
                },
            ],
            migration_skipped: false,
        }
    }
}

// ─── File I/O ─────────────────────────────────────────────────────────────────

pub fn config_path() -> Result<PathBuf, HubError> {
    let dir = dirs::config_local_dir()
        .or_else(dirs::config_dir)
        .ok_or_else(|| HubError::NotFound("config directory".to_string()))?
        .join("ai-ide-hub");
    Ok(dir.join("config.json"))
}

pub fn read_config_from_path(path: &PathBuf) -> Result<Config, HubError> {
    if !path.exists() {
        tracing::info!("No config found at {}, using defaults", path.display());
        return Ok(Config::default());
    }
    let content = std::fs::read_to_string(path)?;
    Ok(serde_json::from_str(&content)?)
}

pub fn write_config_to_path(path: &PathBuf, config: &Config) -> Result<(), HubError> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    // Atomic write: write to temp, then rename
    let tmp = path.with_extension("tmp");
    let content = serde_json::to_string_pretty(config)
        .map_err(|e| HubError::Other(e.to_string()))?;
    std::fs::write(&tmp, content)?;
    std::fs::rename(tmp, path)?;
    Ok(())
}
