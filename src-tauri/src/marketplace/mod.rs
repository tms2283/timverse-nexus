pub mod github;
pub mod skillsmp;
pub mod skillssh;
pub mod url_import;
pub mod web;

use std::path::Path;
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use crate::error::HubError;
use crate::config::MarketplaceSourceConfig;

/// One skill listed by a marketplace source.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketplaceSkill {
    pub name: String,
    /// For GitHub sources: the subpath within the repo.
    /// For SkillsMP and other web-index sources: the full GitHub URL of the skill.
    pub path_in_repo: String,
    pub has_assets: bool,
    pub description: Option<String>,
}

/// A marketplace source.
///
/// The trait is the extension point — adding a source in V2 = implement this.
/// We use `async_trait` because the dispatch layer needs `Box<dyn MarketplaceSource>`
/// trait objects, which native AFIT (Rust 1.75+) doesn't cleanly support yet.
#[async_trait]
#[allow(dead_code)]
pub trait MarketplaceSource: Send + Sync {
    fn id(&self) -> &str;
    fn name(&self) -> &str;

    async fn list_skills(&self) -> Result<Vec<MarketplaceSkill>, HubError>;
    async fn fetch_preview(&self, skill_path: &str) -> Result<String, HubError>;
    async fn download(&self, skill_path: &str, dest: &Path) -> Result<(), HubError>;
}

/// Build a source instance from its config entry.
pub fn build_source(cfg: &MarketplaceSourceConfig) -> Option<Box<dyn MarketplaceSource>> {
    match cfg.source_type.as_str() {
        "github" => Some(Box::new(github::GitHubRepoSource {
            id: cfg.id.clone(),
            display_name: cfg.name.clone(),
            repo: cfg.repo.clone().unwrap_or_default(),
            branch: cfg.branch.clone().unwrap_or_else(|| "main".to_string()),
        })),
        "skillsmp" => Some(Box::new(skillsmp::SkillsMpSource {
            id: cfg.id.clone(),
            display_name: cfg.name.clone(),
            api_key: cfg.api_key.clone(),
        })),
        "web" => Some(Box::new(web::WebSource {
            id: cfg.id.clone(),
            display_name: cfg.name.clone(),
            browse_url: cfg.browse_url.clone().unwrap_or_default(),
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
