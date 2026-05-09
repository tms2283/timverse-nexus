use std::path::{Path, PathBuf};
use crate::error::HubError;
use crate::library::SkillSourceMeta;

/// Parsed result of a GitHub URL.
#[derive(Debug, Clone)]
pub struct ParsedUrl {
    pub repo: String,            // "owner/name"
    pub branch: String,          // refname; defaults to "main" if not in URL
    pub subpath: String,         // skill path inside the repo (may be empty)
    pub kind: UrlKind,
}

#[derive(Debug, Clone)]
pub enum UrlKind {
    /// Full repo (root of repo treated as the skill folder).
    RepoRoot,
    /// `tree/<ref>/<path>` — points at a folder in the repo.
    TreePath,
    /// `raw.githubusercontent.com/.../SKILL.md` — single SKILL.md file.
    RawFile,
}

/// Parse a GitHub URL into the pieces we need to fetch and metadata-stamp it.
///
/// Accepts:
/// - https://github.com/{user}/{repo}
/// - https://github.com/{user}/{repo}/tree/{ref}
/// - https://github.com/{user}/{repo}/tree/{ref}/{path/in/repo}
/// - https://raw.githubusercontent.com/{user}/{repo}/{ref}/{path}/SKILL.md
pub fn parse_github_url(url: &str) -> Result<ParsedUrl, HubError> {
    let trimmed = url.trim().trim_end_matches('/');

    // Raw file
    if let Some(rest) = trimmed.strip_prefix("https://raw.githubusercontent.com/") {
        let parts: Vec<&str> = rest.splitn(4, '/').collect();
        if parts.len() < 4 {
            return Err(HubError::InvalidPath(format!("raw URL too short: {url}")));
        }
        let user = parts[0];
        let repo = parts[1];
        let branch = parts[2];
        let path = parts[3];
        if !path.ends_with("SKILL.md") {
            return Err(HubError::InvalidPath(
                "raw URL must point at a SKILL.md file".to_string(),
            ));
        }
        let subpath = path.trim_end_matches("SKILL.md").trim_end_matches('/').to_string();
        return Ok(ParsedUrl {
            repo: format!("{user}/{repo}"),
            branch: branch.to_string(),
            subpath,
            kind: UrlKind::RawFile,
        });
    }

    // github.com/...
    let rest = trimmed
        .strip_prefix("https://github.com/")
        .or_else(|| trimmed.strip_prefix("http://github.com/"))
        .ok_or_else(|| HubError::InvalidPath(format!("not a GitHub URL: {url}")))?;

    let parts: Vec<&str> = rest.split('/').collect();
    if parts.len() < 2 {
        return Err(HubError::InvalidPath(format!("malformed GitHub URL: {url}")));
    }

    let user = parts[0];
    let repo = parts[1].trim_end_matches(".git");

    // Just `owner/repo`
    if parts.len() == 2 {
        return Ok(ParsedUrl {
            repo: format!("{user}/{repo}"),
            branch: "main".to_string(),
            subpath: String::new(),
            kind: UrlKind::RepoRoot,
        });
    }

    // `owner/repo/tree/<ref>/...`
    if parts.len() >= 4 && parts[2] == "tree" {
        let branch = parts[3].to_string();
        let subpath = if parts.len() > 4 {
            parts[4..].join("/")
        } else {
            String::new()
        };
        return Ok(ParsedUrl {
            repo: format!("{user}/{repo}"),
            branch,
            subpath,
            kind: UrlKind::TreePath,
        });
    }

    Err(HubError::InvalidPath(format!(
        "unrecognized GitHub URL shape: {url}"
    )))
}

/// Import a skill from a GitHub URL into the library.
///
/// For RepoRoot/TreePath: shallow-clone, copy subpath, write meta, cleanup.
/// For RawFile: fetch the SKILL.md, write it standalone, write meta.
///
/// Returns the path of the new skill folder in the library.
#[tracing::instrument(skip(library_path))]
pub async fn import(url: &str, library_path: &Path) -> Result<PathBuf, HubError> {
    let parsed = parse_github_url(url)?;
    tracing::info!(
        repo = %parsed.repo,
        branch = %parsed.branch,
        subpath = %parsed.subpath,
        "importing from URL"
    );

    match parsed.kind {
        UrlKind::RawFile => import_raw(&parsed, library_path).await,
        _ => import_clone(&parsed, library_path, url).await,
    }
}

async fn import_raw(parsed: &ParsedUrl, library_path: &Path) -> Result<PathBuf, HubError> {
    // Derive a skill name from the subpath, or fall back to the repo name
    let skill_name = if parsed.subpath.is_empty() {
        parsed.repo.split('/').next_back().unwrap_or("skill").to_string()
    } else {
        parsed.subpath.rsplit('/').next().unwrap_or("skill").to_string()
    };
    let dest = library_path.join(&skill_name);
    if dest.exists() {
        return Err(HubError::Other(format!(
            "skill '{skill_name}' already exists in library"
        )));
    }
    std::fs::create_dir_all(&dest)?;

    let raw_url = format!(
        "https://raw.githubusercontent.com/{}/{}/{}/SKILL.md",
        parsed.repo, parsed.branch,
        if parsed.subpath.is_empty() { "" } else { &parsed.subpath }
    );
    let client = reqwest::Client::builder()
        .user_agent(format!("ai-ide-hub/{}", env!("CARGO_PKG_VERSION")))
        .build()?;
    let resp = client.get(&raw_url).send().await?;
    if !resp.status().is_success() {
        return Err(HubError::NetworkError(format!("{}: {}", raw_url, resp.status())));
    }
    let content = resp.text().await?;
    std::fs::write(dest.join("SKILL.md"), content)?;

    write_meta(&dest, parsed, None)?;
    Ok(dest)
}

async fn import_clone(parsed: &ParsedUrl, library_path: &Path, original_url: &str) -> Result<PathBuf, HubError> {
    let repo_url = format!("https://github.com/{}.git", parsed.repo);
    let tmpdir = std::env::temp_dir().join(format!(
        "ai-ide-hub-import-{}",
        cheap_uuid()
    ));

    let repo_url_owned = repo_url.clone();
    let branch_owned = parsed.branch.clone();
    let tmpdir_owned = tmpdir.clone();
    let commit = tokio::task::spawn_blocking(move || -> Result<String, HubError> {
        let mut builder = git2::build::RepoBuilder::new();
        let mut fo = git2::FetchOptions::new();
        fo.depth(1);
        builder.fetch_options(fo);
        builder.branch(&branch_owned);
        let repo = builder.clone(&repo_url_owned, &tmpdir_owned)?;
        let head = repo.head()?;
        let oid = head.target().ok_or_else(|| HubError::Git("no HEAD target".into()))?;
        Ok(oid.to_string())
    })
    .await
    .map_err(|e| HubError::Other(format!("join error: {e}")))??;

    let src = if parsed.subpath.is_empty() {
        tmpdir.clone()
    } else {
        tmpdir.join(&parsed.subpath)
    };

    if !src.join("SKILL.md").exists() {
        let _ = std::fs::remove_dir_all(&tmpdir);
        return Err(HubError::NotFound(format!(
            "no SKILL.md found at {} in {}", parsed.subpath, original_url
        )));
    }

    // Derive skill name and destination
    let skill_name = if parsed.subpath.is_empty() {
        parsed.repo.split('/').next_back().unwrap_or("skill").to_string()
    } else {
        parsed.subpath.rsplit('/').next().unwrap_or("skill").to_string()
    };
    let dest = library_path.join(&skill_name);
    if dest.exists() {
        let _ = std::fs::remove_dir_all(&tmpdir);
        return Err(HubError::Other(format!(
            "skill '{skill_name}' already exists in library"
        )));
    }

    copy_dir_skip_git(&src, &dest)?;
    write_meta(&dest, parsed, Some(commit))?;
    let _ = std::fs::remove_dir_all(&tmpdir);
    Ok(dest)
}

fn write_meta(dest: &Path, parsed: &ParsedUrl, commit: Option<String>) -> Result<(), HubError> {
    let meta = SkillSourceMeta {
        source_type: "github".to_string(),
        source_url: Some(format!("https://github.com/{}", parsed.repo)),
        source_ref: Some(parsed.branch.clone()),
        source_commit: commit,
        imported_at: chrono::Utc::now().to_rfc3339(),
        validation_status: "ok".to_string(),
        validation_messages: vec![],
    };
    let json = serde_json::to_string_pretty(&meta)
        .map_err(|e| HubError::Other(e.to_string()))?;
    std::fs::write(dest.join(".skill-meta.json"), json)?;
    Ok(())
}

fn copy_dir_skip_git(src: &Path, dst: &Path) -> Result<(), HubError> {
    std::fs::create_dir_all(dst)?;
    for entry in walkdir::WalkDir::new(src).min_depth(1) {
        let entry = entry.map_err(|e| HubError::Io(e.to_string()))?;
        let rel = entry.path().strip_prefix(src)
            .map_err(|e| HubError::Other(e.to_string()))?;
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

fn cheap_uuid() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("{nanos:x}")
}
