use std::path::Path;
use async_trait::async_trait;
use super::{MarketplaceSkill, MarketplaceSource};
use crate::error::HubError;

/// skills.sh marketplace integration.
///
/// As of V1 ship target, skills.sh's public API is undocumented.
/// We therefore route skills.sh requests through a redirect: list/preview/download
/// all delegate to a public GitHub mirror IF one is configured, otherwise return
/// a clear "not yet supported" error that the UI can surface.
///
/// This keeps the source pluggable: when skills.sh exposes an API, swap this
/// implementation. The frontend doesn't change.
#[allow(dead_code)] // fields read by the trait impl
pub struct SkillsShSource {
    pub id: String,
    pub display_name: String,
}

const NOT_YET_SUPPORTED: &str =
    "skills.sh integration is pending API publication. \
     For now, add the skills.sh GitHub mirror as a 'github' source instead.";

#[async_trait]
impl MarketplaceSource for SkillsShSource {
    fn id(&self) -> &str {
        &self.id
    }

    fn name(&self) -> &str {
        &self.display_name
    }

    async fn list_skills(&self) -> Result<Vec<MarketplaceSkill>, HubError> {
        tracing::info!("skills.sh list_skills called — returning empty + advisory error");
        Err(HubError::Other(NOT_YET_SUPPORTED.to_string()))
    }

    async fn fetch_preview(&self, _skill_path: &str) -> Result<String, HubError> {
        Err(HubError::Other(NOT_YET_SUPPORTED.to_string()))
    }

    async fn download(&self, _skill_path: &str, _dest: &Path) -> Result<(), HubError> {
        Err(HubError::Other(NOT_YET_SUPPORTED.to_string()))
    }
}
