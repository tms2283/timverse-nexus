use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::config::{Config, ProjectEntry};
use crate::error::HubError;
use crate::library::SkillSourceMeta;

/// Detail returned by list_projects — adds runtime info on top of stored ProjectEntry.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectDetail {
    pub name: String,
    pub path: String,
    pub registered_at: String,
    pub skill_count: usize,
    pub skills_dir: Option<String>, // resolved `.claude/skills/` (or first match)
}

/// Subdirectories within a project root that we recognize as IDE skill folders.
/// First match wins. Project owners typically have only one of these.
const SKILL_SUBDIRS: &[&str] = &[
    ".claude/skills",
    ".claude/commands",
    ".cursor/rules",
    ".windsurf/rules",
];

/// Resolve which IDE-skills subdir actually exists under the project root.
/// Returns None if none exist (the caller can still register the project,
/// it just has zero skills until one is created).
fn resolve_skills_dir(project_root: &Path) -> Option<PathBuf> {
    for sub in SKILL_SUBDIRS {
        let p = project_root.join(sub);
        if p.is_dir() {
            return Some(p);
        }
    }
    None
}

/// Count direct subfolders containing a SKILL.md.
fn count_skills(skills_dir: &Path) -> usize {
    fs::read_dir(skills_dir)
        .into_iter()
        .flatten()
        .filter_map(|e| e.ok())
        .filter(|e| e.path().is_dir() && e.path().join("SKILL.md").exists())
        .count()
}

/// Map stored ProjectEntry → ProjectDetail with runtime data filled in.
pub fn list(cfg: &Config) -> Vec<ProjectDetail> {
    cfg.settings
        .projects
        .iter()
        .map(|p| {
            let path = PathBuf::from(&p.path);
            let skills_dir = resolve_skills_dir(&path);
            let skill_count = skills_dir.as_ref().map(|d| count_skills(d)).unwrap_or(0);
            ProjectDetail {
                name: p.name.clone(),
                path: p.path.clone(),
                registered_at: p.registered_at.clone(),
                skill_count,
                skills_dir: skills_dir.map(|d| d.to_string_lossy().into_owned()),
            }
        })
        .collect()
}

/// Add a project. Mutates the passed config.
pub fn add(cfg: &mut Config, project_path: &str) -> Result<(), HubError> {
    let path = Path::new(project_path);
    if !path.is_dir() {
        return Err(HubError::InvalidPath(format!(
            "not a directory: {project_path}"
        )));
    }
    if cfg.settings.projects.iter().any(|p| p.path == project_path) {
        return Err(HubError::Other("project already registered".into()));
    }
    let name = path
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| project_path.to_string());
    cfg.settings.projects.push(ProjectEntry {
        name,
        path: project_path.to_string(),
        registered_at: chrono::Utc::now().to_rfc3339(),
    });
    Ok(())
}

/// Remove a project. Mutates the passed config.
pub fn remove(cfg: &mut Config, project_path: &str) {
    cfg.settings.projects.retain(|p| p.path != project_path);
}

/// Pull a library skill into a project's local skills directory.
/// Creates `.claude/skills/` if no recognized subdir exists yet.
pub fn pull_to(library_skill: &Path, project_root: &Path) -> Result<PathBuf, HubError> {
    if !library_skill.join("SKILL.md").exists() {
        return Err(HubError::InvalidManifest(format!(
            "library skill missing SKILL.md: {}", library_skill.display()
        )));
    }

    let target_dir = match resolve_skills_dir(project_root) {
        Some(d) => d,
        None => {
            // Default to .claude/skills/
            let d = project_root.join(".claude").join("skills");
            fs::create_dir_all(&d)?;
            d
        }
    };

    let name = library_skill
        .file_name()
        .ok_or_else(|| HubError::InvalidPath("skill has no name".into()))?;
    let dest = target_dir.join(name);

    if dest.exists() {
        return Err(HubError::Other(format!(
            "project already contains a skill named '{}'; remove it first or use the Matrix to overwrite",
            name.to_string_lossy()
        )));
    }

    copy_dir_filtered(library_skill, &dest)?;
    tracing::info!(dest = %dest.display(), "pulled to project");
    Ok(dest)
}

/// Push a project-local skill back into the central library.
/// Writes `.skill-meta.json` with `source_type=local` for traceability.
pub fn push_to(project_skill: &Path, library_root: &Path) -> Result<PathBuf, HubError> {
    if !project_skill.join("SKILL.md").exists() {
        return Err(HubError::InvalidManifest(format!(
            "project skill missing SKILL.md: {}", project_skill.display()
        )));
    }
    fs::create_dir_all(library_root)?;
    let name = project_skill
        .file_name()
        .ok_or_else(|| HubError::InvalidPath("project skill has no name".into()))?;
    let dest = library_root.join(name);
    if dest.exists() {
        return Err(HubError::Other(format!(
            "library already contains '{}'; rename or delete first",
            name.to_string_lossy()
        )));
    }

    copy_dir_filtered(project_skill, &dest)?;

    // Write provenance metadata
    let meta = SkillSourceMeta {
        source_type: "local".into(),
        source_url: Some(project_skill.to_string_lossy().into_owned()),
        source_ref: None,
        source_commit: None,
        imported_at: chrono::Utc::now().to_rfc3339(),
        validation_status: "ok".into(),
        validation_messages: vec![],
    };
    let json = serde_json::to_string_pretty(&meta)
        .map_err(|e| HubError::Other(e.to_string()))?;
    fs::write(dest.join(".skill-meta.json"), json)?;

    tracing::info!(dest = %dest.display(), "pushed to library");
    Ok(dest)
}

/// Recursive copy. Skips `.git`, `.skill-meta.json` (regenerated), and dotted dirs
/// that look like vcs noise.
fn copy_dir_filtered(src: &Path, dst: &Path) -> Result<(), HubError> {
    fs::create_dir_all(dst)?;
    for entry in walkdir::WalkDir::new(src).min_depth(1) {
        let entry = entry.map_err(|e| HubError::Io(e.to_string()))?;
        let rel = entry
            .path()
            .strip_prefix(src)
            .map_err(|e| HubError::Other(e.to_string()))?;
        let first = rel
            .components()
            .next()
            .and_then(|c| c.as_os_str().to_str())
            .unwrap_or("");
        if first == ".git" { continue; }

        // Skip the meta file itself (push_to writes a fresh one)
        if rel == Path::new(".skill-meta.json") { continue; }

        let target = dst.join(rel);
        if entry.file_type().is_dir() {
            fs::create_dir_all(&target)?;
        } else if entry.file_type().is_file() {
            if let Some(parent) = target.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::copy(entry.path(), &target)?;
        }
    }
    Ok(())
}
