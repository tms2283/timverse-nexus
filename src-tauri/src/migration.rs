use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use crate::error::HubError;
use crate::library::SkillSourceMeta;

/// Probe known Skills-Manager install locations.
/// Returns the first existing path or None.
pub fn check_skills_manager() -> Option<PathBuf> {
    let home = dirs::home_dir().unwrap_or_default();
    let local_data = dirs::data_local_dir().unwrap_or_default();

    let candidates = [
        local_data.join("Programs").join("skills-manager"),
        local_data.join("skills-manager"),
        home.join(".skills-manager"),
        home.join("skills-manager"),
    ];

    candidates.into_iter().find(|p| p.exists())
}

/// Recursively walk `sm_path` looking for any folder containing a SKILL.md.
/// Each match is copied into `library_root` (only if a skill of the same name
/// doesn't already exist).
///
/// We bound recursion depth at 6 so we don't accidentally traverse system trees
/// if the user pointed us at the wrong place.
#[tracing::instrument]
pub fn import_skills_manager(sm_path: &Path, library_root: &Path) -> Result<u32, HubError> {
    if !sm_path.is_dir() {
        return Err(HubError::InvalidPath(format!(
            "not a directory: {}", sm_path.display()
        )));
    }
    fs::create_dir_all(library_root)?;

    let mut imported: u32 = 0;
    let mut skipped: u32 = 0;

    for entry in walkdir::WalkDir::new(sm_path)
        .max_depth(6)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        if !entry.file_type().is_file() { continue; }
        if entry.file_name() != "SKILL.md" { continue; }

        let skill_dir = match entry.path().parent() {
            Some(p) => p.to_path_buf(),
            None => continue,
        };
        // Skip cases where SKILL.md is at the repo root (the parent IS sm_path)
        if skill_dir == sm_path { continue; }

        let name = match skill_dir.file_name() {
            Some(n) => n.to_string_lossy().into_owned(),
            None => continue,
        };
        if name.starts_with('.') { continue; }

        let dest = library_root.join(&name);
        if dest.exists() {
            tracing::warn!(name, "skipping — library already has this skill");
            skipped += 1;
            continue;
        }

        // Copy the skill folder
        copy_dir_filtered(&skill_dir, &dest)?;

        // Stamp metadata
        let meta = SkillSourceMeta {
            source_type: "skills-manager-import".to_string(),
            source_url: Some(skill_dir.to_string_lossy().into_owned()),
            source_ref: None,
            source_commit: None,
            imported_at: chrono::Utc::now().to_rfc3339(),
            validation_status: "ok".to_string(),
            validation_messages: vec![],
        };
        let json = serde_json::to_string_pretty(&meta)
            .map_err(|e| HubError::Other(e.to_string()))?;
        fs::write(dest.join(".skill-meta.json"), json)?;

        imported += 1;
    }

    tracing::info!(imported, skipped, "Skills-Manager import complete");
    Ok(imported)
}

/// Copy a directory; skip `.git` and pre-existing `.skill-meta.json` (we'll write a fresh one).
fn copy_dir_filtered(src: &Path, dst: &Path) -> Result<(), HubError> {
    fs::create_dir_all(dst)?;
    for entry in walkdir::WalkDir::new(src).min_depth(1) {
        let entry = entry.map_err(|e| HubError::Io(e.to_string()))?;
        let rel = entry
            .path()
            .strip_prefix(src)
            .map_err(|e| HubError::Other(e.to_string()))?;
        let first = rel.components().next().and_then(|c| c.as_os_str().to_str()).unwrap_or("");
        if first == ".git" { continue; }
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

// ─── ZIP export ──────────────────────────────────────────────────────────────

/// Export the library directory as a zip file.
/// Inside the archive, paths are relative to `library_path` so the archive
/// extracts as a flat skill collection (skill-name/SKILL.md, etc.).
#[tracing::instrument]
pub fn export_library_zip(library_path: &Path, dest_zip: &Path) -> Result<(), HubError> {
    if !library_path.is_dir() {
        return Err(HubError::InvalidPath(format!(
            "library path not a directory: {}", library_path.display()
        )));
    }
    if let Some(parent) = dest_zip.parent() {
        fs::create_dir_all(parent)?;
    }

    let file = File::create(dest_zip)?;
    let mut zip = zip::ZipWriter::new(file);
    let options = zip::write::FileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .unix_permissions(0o644);

    let mut buf = Vec::with_capacity(64 * 1024);

    for entry in walkdir::WalkDir::new(library_path).min_depth(1) {
        let entry = entry.map_err(|e| HubError::Io(e.to_string()))?;
        let rel = entry
            .path()
            .strip_prefix(library_path)
            .map_err(|e| HubError::Other(e.to_string()))?;
        let rel_str = rel.to_string_lossy().replace('\\', "/");

        if entry.file_type().is_dir() {
            // Add directory entry (zip uses trailing /)
            let dir_name = if rel_str.ends_with('/') {
                rel_str
            } else {
                format!("{rel_str}/")
            };
            zip.add_directory(&dir_name, options)
                .map_err(|e| HubError::Other(e.to_string()))?;
        } else if entry.file_type().is_file() {
            zip.start_file(&rel_str, options)
                .map_err(|e| HubError::Other(e.to_string()))?;
            buf.clear();
            let mut f = File::open(entry.path())?;
            f.read_to_end(&mut buf)?;
            zip.write_all(&buf)?;
        }
    }

    zip.finish().map_err(|e| HubError::Other(e.to_string()))?;
    tracing::info!(dest = %dest_zip.display(), "library exported as zip");
    Ok(())
}
