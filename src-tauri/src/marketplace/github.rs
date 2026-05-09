use std::path::Path;
use async_trait::async_trait;
use serde::Deserialize;

use super::{MarketplaceSkill, MarketplaceSource};
use crate::error::HubError;
use crate::library::SkillSourceMeta;

/// Reads skills from any GitHub repository whose root contains skill folders
/// with `SKILL.md` files.
#[allow(dead_code)] // fields read by the trait impl below
pub struct GitHubRepoSource {
    pub id: String,
    pub display_name: String,
    pub repo: String,    // "owner/name"
    pub branch: String,
}

/// Subset of the GitHub Trees API response we care about.
#[derive(Debug, Deserialize)]
struct TreeResponse {
    tree: Vec<TreeEntry>,
    #[allow(dead_code)]
    truncated: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct TreeEntry {
    path: String,
    #[serde(rename = "type")]
    kind: String, // "blob" | "tree"
}

fn user_agent() -> String {
    format!("ai-ide-hub/{}", env!("CARGO_PKG_VERSION"))
}

#[async_trait]
impl MarketplaceSource for GitHubRepoSource {
    fn id(&self) -> &str {
        &self.id
    }

    fn name(&self) -> &str {
        &self.display_name
    }

    /// List all skill folders in the repo. A "skill folder" = the parent of any SKILL.md.
    /// Skills nested at any depth are flattened into the result list.
    async fn list_skills(&self) -> Result<Vec<MarketplaceSkill>, HubError> {
        let url = format!(
            "https://api.github.com/repos/{}/git/trees/{}?recursive=1",
            self.repo, self.branch
        );
        tracing::info!(url = %url, "fetching GitHub repo tree");

        let client = reqwest::Client::builder()
            .user_agent(user_agent())
            .build()?;
        let resp = client.get(&url).send().await?;
        if !resp.status().is_success() {
            return Err(HubError::NetworkError(format!(
                "GitHub returned {} for {}", resp.status(), url
            )));
        }
        let tree: TreeResponse = resp.json().await?;

        // Find every "/SKILL.md" blob; the parent path is the skill folder.
        let mut skill_folders: std::collections::BTreeMap<String, bool> = std::collections::BTreeMap::new();
        for entry in &tree.tree {
            if entry.kind != "blob" { continue; }
            if !entry.path.ends_with("/SKILL.md") && entry.path != "SKILL.md" { continue; }

            let folder = if entry.path == "SKILL.md" {
                String::new()
            } else {
                entry.path[..entry.path.len() - "/SKILL.md".len()].to_string()
            };
            skill_folders.entry(folder).or_insert(false);
        }

        // Mark which folders have an `assets/` subdir
        for entry in &tree.tree {
            if entry.kind != "tree" { continue; }
            if let Some(folder) = entry.path.strip_suffix("/assets") {
                if let Some(has) = skill_folders.get_mut(folder) {
                    *has = true;
                }
            }
        }

        let skills: Vec<MarketplaceSkill> = skill_folders
            .into_iter()
            .map(|(folder, has_assets)| {
                let name = if folder.is_empty() {
                    self.repo.split('/').next_back().unwrap_or("skill").to_string()
                } else {
                    folder.rsplit('/').next().unwrap_or(&folder).to_string()
                };
                MarketplaceSkill {
                    name,
                    path_in_repo: folder,
                    has_assets,
                    description: None,
                }
            })
            .collect();

        tracing::info!(count = skills.len(), repo = %self.repo, "skills listed");
        Ok(skills)
    }

    /// Fetch the SKILL.md text from raw.githubusercontent.com.
    async fn fetch_preview(&self, skill_path: &str) -> Result<String, HubError> {
        let url = if skill_path.is_empty() {
            format!("https://raw.githubusercontent.com/{}/{}/SKILL.md", self.repo, self.branch)
        } else {
            format!("https://raw.githubusercontent.com/{}/{}/{}/SKILL.md",
                self.repo, self.branch, skill_path)
        };
        let client = reqwest::Client::builder().user_agent(user_agent()).build()?;
        let resp = client.get(&url).send().await?;
        if !resp.status().is_success() {
            return Err(HubError::NetworkError(format!("{}: {}", url, resp.status())));
        }
        Ok(resp.text().await?)
    }

    /// Download a skill from GitHub into the destination library.
    /// Strategy: shallow clone the whole repo into a tempdir, copy the skill folder
    /// into dest, write `.skill-meta.json`, then clean up the tempdir.
    /// This is more reliable than fetching individual files via API
    /// (no rate limits, gets all assets at once, gets the commit hash for the metadata file).
    async fn download(&self, skill_path: &str, dest: &Path) -> Result<(), HubError> {
        let repo_url = format!("https://github.com/{}.git", self.repo);
        let tmpdir = std::env::temp_dir().join(format!("ai-ide-hub-clone-{}", uuid_like()));
        tracing::info!(repo_url = %repo_url, tmpdir = %tmpdir.display(), "cloning");

        // Clone is sync (git2). Run on a blocking thread so we don't block the async runtime.
        let repo_url_owned = repo_url.clone();
        let branch_owned = self.branch.clone();
        let tmpdir_owned = tmpdir.clone();
        let commit = tokio::task::spawn_blocking(move || -> Result<String, HubError> {
            let mut builder = git2::build::RepoBuilder::new();
            let mut fo = git2::FetchOptions::new();
            fo.depth(1); // shallow
            builder.fetch_options(fo);
            builder.branch(&branch_owned);
            let repo = builder.clone(&repo_url_owned, &tmpdir_owned)?;
            let head = repo.head()?;
            let oid = head
                .target()
                .ok_or_else(|| HubError::Git("HEAD has no target".into()))?;
            Ok(oid.to_string())
        })
        .await
        .map_err(|e| HubError::Other(format!("join error: {e}")))??;

        // Copy from {tmpdir}/{skill_path} → dest
        let src = if skill_path.is_empty() {
            tmpdir.clone()
        } else {
            tmpdir.join(skill_path)
        };
        if !src.join("SKILL.md").exists() {
            let _ = std::fs::remove_dir_all(&tmpdir);
            return Err(HubError::NotFound(format!(
                "no SKILL.md at {} in cloned repo", skill_path
            )));
        }

        // Wipe destination if it exists, then copy
        if dest.exists() {
            std::fs::remove_dir_all(dest)?;
        }
        copy_dir_filtered(&src, dest)?;

        // Write .skill-meta.json
        let meta = SkillSourceMeta {
            source_type: "github".to_string(),
            source_url: Some(format!("https://github.com/{}", self.repo)),
            source_ref: Some(self.branch.clone()),
            source_commit: Some(commit),
            imported_at: chrono::Utc::now().to_rfc3339(),
            validation_status: "ok".to_string(),
            validation_messages: vec![],
        };
        let meta_path = dest.join(".skill-meta.json");
        let json = serde_json::to_string_pretty(&meta)
            .map_err(|e| HubError::Other(e.to_string()))?;
        std::fs::write(&meta_path, json)?;

        // Cleanup
        let _ = std::fs::remove_dir_all(&tmpdir);
        tracing::info!(dest = %dest.display(), "skill downloaded");
        Ok(())
    }
}

/// Recursive copy that skips `.git` to keep cloned skill folders clean.
fn copy_dir_filtered(src: &Path, dst: &Path) -> Result<(), HubError> {
    std::fs::create_dir_all(dst)?;
    for entry in walkdir::WalkDir::new(src).min_depth(1) {
        let entry = entry.map_err(|e| HubError::Io(e.to_string()))?;
        let rel = entry.path().strip_prefix(src)
            .map_err(|e| HubError::Other(e.to_string()))?;

        // Skip .git, hidden vcs dirs, the temp lockfile we use elsewhere
        let first = rel.components().next().and_then(|c| c.as_os_str().to_str()).unwrap_or("");
        if first == ".git" { continue; }

        let target = dst.join(rel);
        if entry.file_type().is_dir() {
            std::fs::create_dir_all(&target)?;
        } else if entry.file_type().is_file() {
            if let Some(parent) = target.parent() {
                std::fs::create_dir_all(parent)?;
            }
            std::fs::copy(entry.path(), &target)?;
        }
    }
    Ok(())
}

/// Cheap unique-enough id for tempdir names. Avoids pulling in the `uuid` crate.
fn uuid_like() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("{nanos:x}")
}
