pub mod github;
pub mod skillssh;
pub mod url_import;

use std::path::Path;
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use crate::error::HubError;
use crate::config::MarketplaceSourceConfig;

/// One skill listed by a marketplace source.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketplaceSkill {
    pub name: String,
    pub path_in_repo: String,
    pub has_assets: bool,
    pub description: Option<String>,
}

/// A marketplace source. Implementations: GitHub repo, skills.sh API, etc.
///
/// Adding a source in V2 = implement this trait. No core logic changes.
/// We use `async_trait` because the dispatch layer needs `Box<dyn MarketplaceSource>`
/// trait objects, which native AFIT (Rust 1.75+) doesn't easily support yet.
#[async_trait]
#[allow(dead_code)] // dispatched dynamically in Phase 5 via Box<dyn …>
pub trait MarketplaceSource: Send + Sync {
    fn id(&self) -> &str;
    fn name(&self) -> &str;

    async fn list_skills(&self) -> Result<Vec<MarketplaceSkill>, HubError>;
    async fn fetch_preview(&self, skill_path: &str) -> Result<String, HubError>;
    async fn download(&self, skill_path: &str, dest: &Path) -> Result<(), HubError>;
}

/// Build a source instance from its config entry.
/// Returns None for unknown source types — caller decides how to handle.
pub fn build_source(cfg: &MarketplaceSourceConfig) -> Option<Box<dyn MarketplaceSource>> {
    match cfg.source_type.as_str() {
        "github" => Some(Box::new(github::GitHubRepoSource {
            id: cfg.id.clone(),
            display_name: cfg.name.clone(),
            repo: cfg.repo.clone().unwrap_or_default(),
            branch: cfg.branch.clone().unwrap_or_else(|| "main".to_string()),
        })),
        "skillssh" => Some(Box::new(skillssh::SkillsShSource {
            id: cfg.id.clone(),
            display_name: cfg.name.clone(),
        })),
        _ => {
            tracing::warn!(source_type = %cfg.source_type, "unknown marketplace source type");
            None
        }
    }
}
