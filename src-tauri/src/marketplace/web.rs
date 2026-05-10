use std::path::Path;
use async_trait::async_trait;
use super::{MarketplaceSkill, MarketplaceSource};
use crate::error::HubError;

/// Web marketplace source — browse-in-browser, URL-import workflow.
///
/// These are websites (SkillMarket.live, ClaudeMarketplaces.com, Skillgate, etc.)
/// that don't expose a programmable API. The app opens them in the default browser;
/// the user finds a skill they want, copies its GitHub URL, and pastes it into the
/// Library URL import bar to install it.
///
/// list_skills() returns a descriptive error that the Marketplace screen displays
/// alongside an "Open in browser" button.
pub struct WebSource {
    pub id: String,
    pub display_name: String,
    #[allow(dead_code)] // used by frontend via get_source_browse_url command
    pub browse_url: String,
}

const WEB_SOURCE_MSG: &str = "This marketplace is a website — browse it in your browser, \
    find a skill, then paste its GitHub URL into the Library search bar to install it.";

#[async_trait]
impl MarketplaceSource for WebSource {
    fn id(&self) -> &str { &self.id }
    fn name(&self) -> &str { &self.display_name }

    async fn list_skills(&self) -> Result<Vec<MarketplaceSkill>, HubError> {
        // Signal to the frontend that this is a web-type source.
        Err(HubError::Other(WEB_SOURCE_MSG.to_string()))
    }

    async fn fetch_preview(&self, _skill_path: &str) -> Result<String, HubError> {
        Err(HubError::Other(WEB_SOURCE_MSG.to_string()))
    }

    async fn download(&self, _skill_path: &str, _dest: &Path) -> Result<(), HubError> {
        Err(HubError::Other(WEB_SOURCE_MSG.to_string()))
    }
}

/// Returns the browse URL for a web-type source so the frontend can open it.
#[allow(dead_code)]
pub fn browse_url_for(id: &str, sources: &[crate::config::MarketplaceSourceConfig]) -> Option<String> {
    sources
        .iter()
        .find(|s| s.id == id)
        .and_then(|s| s.browse_url.clone())
}
