use std::path::Path;
use async_trait::async_trait;
use super::{MarketplaceSkill, MarketplaceSource};
use crate::error::HubError;

/// Reads skills from any GitHub repository whose root contains skill folders
/// with `SKILL.md` files. Phase 5 implements the actual fetching.
#[allow(dead_code)] // fields read by Phase 5 trait impl
pub struct GitHubRepoSource {
    pub id: String,
    pub display_name: String,
    pub repo: String,    // "owner/name"
    pub branch: String,
}

#[async_trait]
impl MarketplaceSource for GitHubRepoSource {
    fn id(&self) -> &str {
        &self.id
    }

    fn name(&self) -> &str {
        &self.display_name
    }

    async fn list_skills(&self) -> Result<Vec<MarketplaceSkill>, HubError> {
        // Phase 5: GET /repos/{repo}/git/trees/{branch}?recursive=1
        // Filter for entries ending in /SKILL.md
        tracing::info!(repo = %self.repo, branch = %self.branch, "list_skills (stub)");
        Ok(vec![])
    }

    async fn fetch_preview(&self, _skill_path: &str) -> Result<String, HubError> {
        // Phase 5: fetch raw.githubusercontent.com
        Ok(String::new())
    }

    async fn download(&self, _skill_path: &str, _dest: &Path) -> Result<(), HubError> {
        // Phase 5: shallow clone or per-file download + write .skill-meta.json
        Ok(())
    }
}
