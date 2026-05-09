use std::path::Path;
use async_trait::async_trait;
use super::{MarketplaceSkill, MarketplaceSource};
use crate::error::HubError;

/// skills.sh marketplace integration.
/// API surface needs research during Phase 5; if it turns out to be
/// undocumented or unstable, this can be deferred to V1.5.
#[allow(dead_code)] // fields read by Phase 5 trait impl
pub struct SkillsShSource {
    pub id: String,
    pub display_name: String,
}

#[async_trait]
impl MarketplaceSource for SkillsShSource {
    fn id(&self) -> &str {
        &self.id
    }

    fn name(&self) -> &str {
        &self.display_name
    }

    async fn list_skills(&self) -> Result<Vec<MarketplaceSkill>, HubError> {
        tracing::info!("skills.sh list_skills (stub)");
        Ok(vec![])
    }

    async fn fetch_preview(&self, _skill_path: &str) -> Result<String, HubError> {
        Ok(String::new())
    }

    async fn download(&self, _skill_path: &str, _dest: &Path) -> Result<(), HubError> {
        Ok(())
    }
}
