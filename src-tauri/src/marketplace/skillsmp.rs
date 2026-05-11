use std::path::Path;
use async_trait::async_trait;

use super::{MarketplaceSkill, MarketplaceSource};
use crate::error::HubError;
use crate::library::SkillSourceMeta;

pub struct SkillsMpSource {
    pub id: String,
    pub display_name: String,
    pub api_key: Option<String>,
}

fn user_agent() -> String {
    format!("ai-ide-hub/{}", env!("CARGO_PKG_VERSION"))
}

/// Parse the GitHub URL stored in a SkillsMP result into (repo, subpath).
/// Handles: "https://github.com/owner/repo" and
///          "https://github.com/owner/repo/tree/branch/path/to/skill"
fn parse_github_url(url: &str) -> Option<(String, String)> {
    let rest = url.trim().strip_prefix("https://github.com/")?;
    let parts: Vec<&str> = rest.split('/').collect();
    if parts.len() < 2 { return None; }
    let repo = format!("{}/{}", parts[0], parts[1].trim_end_matches(".git"));
    let subpath = if parts.len() > 4 && parts[2] == "tree" {
        parts[4..].join("/")
    } else {
        String::new()
    };
    Some((repo, subpath))
}

#[async_trait]
impl MarketplaceSource for SkillsMpSource {
    fn id(&self) -> &str { &self.id }
    fn name(&self) -> &str { &self.display_name }

    /// Browse top skills. Default query is "claude" sorted by stars.
    /// The caller can pass a different query via the search flow.
    async fn list_skills(&self) -> Result<Vec<MarketplaceSkill>, HubError> {
        self.search("claude", "stars", 50).await
    }

    async fn fetch_preview(&self, skill_github_url: &str) -> Result<String, HubError> {
        // skill_github_url is the full GitHub URL stored in path_in_repo
        let (repo, subpath) = parse_github_url(skill_github_url)
            .ok_or_else(|| HubError::InvalidPath(
                format!("cannot parse GitHub URL: {skill_github_url}")
            ))?;

        // Try main branch first, then master
        let client = reqwest::Client::builder().user_agent(user_agent()).build()?;
        for branch in &["main", "master"] {
            let raw_url = if subpath.is_empty() {
                format!("https://raw.githubusercontent.com/{repo}/{branch}/SKILL.md")
            } else {
                format!("https://raw.githubusercontent.com/{repo}/{branch}/{subpath}/SKILL.md")
            };
            let resp = client.get(&raw_url).send().await?;
            if resp.status().is_success() {
                return Ok(resp.text().await?);
            }
        }

        Err(HubError::NotFound(format!("SKILL.md not found for {skill_github_url}")))
    }

    async fn download(&self, skill_github_url: &str, dest: &Path) -> Result<(), HubError> {
        use crate::marketplace::url_import;
        let parent = dest.parent()
            .ok_or_else(|| HubError::InvalidPath("dest has no parent".to_string()))?;

        let result_path = url_import::import(skill_github_url, parent).await?;

        if result_path != dest {
            if dest.exists() { std::fs::remove_dir_all(dest)?; }
            std::fs::rename(&result_path, dest)?;
        }

        // Stamp SkillsMP provenance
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

impl SkillsMpSource {
    /// Actual search implementation — accepts a custom query string.
    pub async fn search(&self, q: &str, sort_by: &str, limit: u32) -> Result<Vec<MarketplaceSkill>, HubError> {
        let url = format!(
            "https://skillsmp.com/api/v1/skills/search?q={}&sortBy={}&limit={}",
            urlencoding::encode(q), sort_by, limit
        );
        tracing::info!(url = %url, "SkillsMP search");

        let mut req = reqwest::Client::builder()
            .user_agent(user_agent())
            .build()?
            .get(&url);

        if let Some(key) = &self.api_key {
            req = req.header("Authorization", format!("Bearer {key}"));
        }

        let resp = req.send().await?;
        if resp.status() == 429 {
            return Err(HubError::NetworkError(
                "SkillsMP rate limit reached (50 req/day anonymous). \
                 Add an API key in Settings for 500 req/day."
                    .to_string(),
            ));
        }
        if !resp.status().is_success() {
            return Err(HubError::NetworkError(format!(
                "SkillsMP API returned {}", resp.status()
            )));
        }

        let body: serde_json::Value = resp.json().await?;

        // Defensive: API may return {data:[...]}, {skills:[...]}, or just [...]
        let items = body.get("data")
            .or_else(|| body.get("skills"))
            .or_else(|| body.get("results"))
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_else(|| {
                // Maybe the top-level IS the array
                body.as_array().cloned().unwrap_or_default()
            });

        let skills: Vec<MarketplaceSkill> = items.into_iter().filter_map(|raw| {
            // Accept various field name conventions across API versions
            let name = raw.get("name")
                .or_else(|| raw.get("title"))?
                .as_str()?
                .to_string();

            let github_url = raw.get("github_url")
                .or_else(|| raw.get("githubUrl"))
                .or_else(|| raw.get("url"))
                .or_else(|| raw.get("repo_url"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();

            // Only include skills that have a usable GitHub URL
            if github_url.is_empty() || !github_url.contains("github.com") {
                return None;
            }

            let description = raw.get("description")
                .or_else(|| raw.get("desc"))
                .and_then(|v| v.as_str())
                .map(|s| {
                    // Trim long descriptions to one line for the list view
                    let first_line = s.lines().next().unwrap_or(s);
                    if first_line.len() > 80 {
                        format!("{}…", &first_line[..80])
                    } else {
                        first_line.to_string()
                    }
                });

            let has_assets = raw.get("has_assets")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);

            Some(MarketplaceSkill { name, path_in_repo: github_url, has_assets, description })
        })
        .collect();

        tracing::info!(count = skills.len(), q = q, "SkillsMP results");
        Ok(skills)
    }
}
