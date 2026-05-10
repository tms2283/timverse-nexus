use std::path::Path;
use async_trait::async_trait;
use serde::Deserialize;

use super::{MarketplaceSkill, MarketplaceSource};
use crate::error::HubError;
use crate::library::SkillSourceMeta;

/// SkillsMP REST API integration.
/// Endpoint: GET https://skillsmp.com/api/v1/skills/search?q=<query>&sortBy=stars&limit=50
/// Anonymous tier: 50 req/day, 10 req/min. No API key needed.
/// Authenticated tier: 500 req/day — user can add api_key in Settings for higher limits.
pub struct SkillsMpSource {
    pub id: String,
    pub display_name: String,
    pub api_key: Option<String>,
}

/// Shape of a single skill in the SkillsMP API response.
/// Kept as documentation; we parse via serde_json::Value for forward-compatibility.
#[allow(dead_code)]
#[derive(Debug, Deserialize)]
struct SkillsMpSkill {
    name: Option<String>,
    github_url: Option<String>,
    description: Option<String>,
    stars: Option<u64>,
    category: Option<String>,
}

#[allow(dead_code)]
#[derive(Debug, Deserialize)]
struct SkillsMpResponse {
    skills: Vec<SkillsMpSkill>,
}

fn user_agent() -> String {
    format!("ai-ide-hub/{}", env!("CARGO_PKG_VERSION"))
}

/// Convert a SkillsMP skill's github_url into a (repo, subpath) pair we can
/// pass to our existing GitHub download machinery.
///
/// Examples:
///   "https://github.com/obra/superpowers" → ("obra/superpowers", "")
///   "https://github.com/abc/repo/tree/main/skills/my-skill" → ("abc/repo", "skills/my-skill")
fn parse_github_url(url: &str) -> Option<(String, String)> {
    let rest = url
        .trim()
        .strip_prefix("https://github.com/")?;

    let parts: Vec<&str> = rest.split('/').collect();
    if parts.len() < 2 { return None; }

    let repo = format!("{}/{}", parts[0], parts[1]);

    // Skip /tree/<branch>/ segments
    let subpath = if parts.len() > 4 && parts[2] == "tree" {
        // parts[3] = branch, parts[4..] = path
        parts[4..].join("/")
    } else if parts.len() > 2 {
        parts[2..].join("/")
    } else {
        String::new()
    };

    Some((repo, subpath))
}

#[async_trait]
impl MarketplaceSource for SkillsMpSource {
    fn id(&self) -> &str { &self.id }
    fn name(&self) -> &str { &self.display_name }

    /// Fetches top-starred skills from SkillsMP. Uses a broad query ("claude code")
    /// so the initial browse shows a useful variety. Users can refine via URL import.
    async fn list_skills(&self) -> Result<Vec<MarketplaceSkill>, HubError> {
        let mut req = reqwest::Client::builder()
            .user_agent(user_agent())
            .build()?
            .get("https://skillsmp.com/api/v1/skills/search")
            .query(&[("q", "claude code"), ("sortBy", "stars"), ("limit", "50")]);

        if let Some(key) = &self.api_key {
            req = req.header("Authorization", format!("Bearer {key}"));
        }

        let resp = req.send().await?;

        if resp.status() == 429 {
            return Err(HubError::NetworkError(
                "SkillsMP daily API quota reached (50 req/day for anonymous). \
                 Add an API key in Settings for 500 req/day, or browse at skillsmp.com."
                    .to_string(),
            ));
        }
        if !resp.status().is_success() {
            return Err(HubError::NetworkError(format!(
                "SkillsMP API returned {}",
                resp.status()
            )));
        }

        let body: serde_json::Value = resp.json().await?;

        // The API returns { skills: [...] } but handle schema variations gracefully
        let skills_raw = body.get("skills")
            .and_then(|s| s.as_array())
            .cloned()
            .unwrap_or_default();

        let skills: Vec<MarketplaceSkill> = skills_raw
            .into_iter()
            .filter_map(|raw| {
                let name = raw.get("name")?.as_str()?.to_string();
                let github_url = raw.get("github_url")
                    .or_else(|| raw.get("githubUrl"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                let description = raw.get("description")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string());
                let has_assets = raw.get("has_assets")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);

                Some(MarketplaceSkill {
                    name,
                    path_in_repo: github_url,   // we store the full GitHub URL in path_in_repo for web sources
                    has_assets,
                    description,
                })
            })
            .collect();

        tracing::info!(count = skills.len(), "SkillsMP list_skills complete");
        Ok(skills)
    }

    /// Preview: fetch the SKILL.md from the skill's GitHub URL.
    async fn fetch_preview(&self, skill_github_url: &str) -> Result<String, HubError> {
        // skill_github_url is the full GitHub URL stored in path_in_repo
        let (repo, subpath) = parse_github_url(skill_github_url)
            .ok_or_else(|| HubError::InvalidPath(format!("cannot parse GitHub URL: {skill_github_url}")))?;

        let raw_url = if subpath.is_empty() {
            format!("https://raw.githubusercontent.com/{repo}/main/SKILL.md")
        } else {
            format!("https://raw.githubusercontent.com/{repo}/main/{subpath}/SKILL.md")
        };

        let client = reqwest::Client::builder().user_agent(user_agent()).build()?;
        let resp = client.get(&raw_url).send().await?;

        if resp.status() == 404 {
            // Try HEAD branch
            let alt = if subpath.is_empty() {
                format!("https://raw.githubusercontent.com/{repo}/master/SKILL.md")
            } else {
                format!("https://raw.githubusercontent.com/{repo}/master/{subpath}/SKILL.md")
            };
            let resp2 = client.get(&alt).send().await?;
            if resp2.status().is_success() {
                return Ok(resp2.text().await?);
            }
        }

        if !resp.status().is_success() {
            return Err(HubError::NotFound(format!(
                "SKILL.md not found at {raw_url}"
            )));
        }

        Ok(resp.text().await?)
    }

    /// Download via our existing URL import machinery, which handles the full clone.
    async fn download(&self, skill_github_url: &str, dest: &Path) -> Result<(), HubError> {
        // Re-use our GitHub source download logic via url_import
        use crate::marketplace::url_import;
        let parent = dest.parent()
            .ok_or_else(|| HubError::InvalidPath("dest has no parent".to_string()))?;

        let result_path = url_import::import(skill_github_url, parent).await?;

        // url_import picks its own folder name; if it differs from dest, rename
        if result_path != dest {
            if dest.exists() { std::fs::remove_dir_all(dest)?; }
            std::fs::rename(&result_path, dest)?;
        }

        // Stamp source metadata with SkillsMP provenance
        let meta = SkillSourceMeta {
            source_type: "skillsmp".to_string(),
            source_url: Some(skill_github_url.to_string()),
            source_ref: None,
            source_commit: None,
            imported_at: chrono::Utc::now().to_rfc3339(),
            validation_status: "ok".to_string(),
            validation_messages: vec![],
        };
        let json = serde_json::to_string_pretty(&meta)
            .map_err(|e| HubError::Other(e.to_string()))?;
        std::fs::write(dest.join(".skill-meta.json"), json)?;

        Ok(())
    }
}
