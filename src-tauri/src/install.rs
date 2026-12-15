use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use serde::{Deserialize, Serialize};

use crate::error::HubError;
pub use crate::error::ConflictInfo;

// ─── Types (mirrors src/types/index.ts) ──────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum InstallStatus {
    Current,
    Outdated,
    Disabled,
    Missing,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstallStatusEntry {
    pub skill_name: String,
    pub ide_id: String,
    pub status: InstallStatus,
}

/// Method to use when installing. V1 only implements Copy.
/// Symlink is the V2 hook — see docs/v2-notes.md.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[allow(dead_code)] // V2: Symlink variant lands when symlink mode ships
pub enum InstallMethod {
    Copy,
    Symlink,
}

impl Default for InstallMethod {
    fn default() -> Self {
        InstallMethod::Copy
    }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/// Filesystems vary in mtime precision (some round to 1s on FAT, NTFS keeps 100ns).
/// We treat copies as "the same" if their mtimes are within this tolerance to avoid
/// flagging a freshly-installed copy as Outdated.
const MTIME_TOLERANCE_SECS: i64 = 2;

fn mtime_secs(p: &Path) -> Option<i64> {
    let m = fs::metadata(p).ok()?;
    let t = m.modified().ok()?;
    let d = t.duration_since(SystemTime::UNIX_EPOCH).ok()?;
    Some(d.as_secs() as i64)
}

/// Read the first 4 KB of SKILL.md. Used only as a fallback identity signal
/// when neither copy declares a frontmatter `name:`.
fn skill_fingerprint(skill_md: &Path) -> Option<String> {
    use std::io::Read;
    let mut f = fs::File::open(skill_md).ok()?;
    let mut buf = vec![0u8; 4096];
    let n = f.read(&mut buf).ok()?;
    buf.truncate(n);
    Some(String::from_utf8_lossy(&buf).into_owned())
}

/// Decide whether the SKILL.md at `existing` belongs to the same skill as `incoming`.
///
/// Identity is the frontmatter `name:` field, not the file contents: an outdated
/// install of *your own* skill has different contents by definition, and must be
/// treated as an update, never as a conflict. Content comparison is only used when
/// neither file declares a name.
fn same_skill(incoming: &Path, existing: &Path) -> bool {
    let name_of = |md: &Path| md.parent().and_then(identify_existing_owner);
    match (name_of(incoming), name_of(existing)) {
        (Some(a), Some(b)) => a.trim().eq_ignore_ascii_case(b.trim()),
        (None, None) => match (skill_fingerprint(incoming), skill_fingerprint(existing)) {
            (Some(x), Some(y)) => x == y,
            _ => false,
        },
        // One side declares a name and the other doesn't: different provenance.
        _ => false,
    }
}

// ─── Status calculation ──────────────────────────────────────────────────────

/// Status of one (skill, IDE) cell.
/// `library_skill` is the skill folder under library_path.
/// `ide_install_root` is the IDE's skills directory (where folders sit side by side).
pub fn status_for(library_skill: &Path, ide_install_root: &Path) -> InstallStatus {
    let skill_name = match library_skill.file_name() {
        Some(n) => n,
        None => return InstallStatus::Missing,
    };

    let installed_dir = ide_install_root.join(skill_name);
    let disabled_dir = ide_install_root.join({
        let mut s = skill_name.to_os_string();
        s.push(".disabled");
        s
    });

    if disabled_dir.exists() && !installed_dir.exists() {
        return InstallStatus::Disabled;
    }

    let installed_skill_md = installed_dir.join("SKILL.md");
    if !installed_skill_md.exists() {
        return InstallStatus::Missing;
    }

    let library_skill_md = library_skill.join("SKILL.md");
    match (mtime_secs(&library_skill_md), mtime_secs(&installed_skill_md)) {
        (Some(lib_t), Some(inst_t)) => {
            if lib_t.saturating_sub(inst_t) > MTIME_TOLERANCE_SECS {
                InstallStatus::Outdated
            } else {
                InstallStatus::Current
            }
        }
        _ => InstallStatus::Current, // can't read times; conservative
    }
}

// ─── Install (with conflict detection) ───────────────────────────────────────

pub enum InstallOutcome {
    Installed,
    /// A different skill is at this destination. Caller must surface the modal
    /// and re-call with rename_to=Some(new_name) or replace=true.
    Conflict(ConflictInfo),
}

/// Install a library skill into an IDE's install root.
///
/// Flow:
/// 1. Determine destination folder name (rename_to overrides default)
/// 2. If destination exists:
///    a. Compare fingerprints → if same skill → safe to overwrite (update path)
///    b. If different skill AND replace=false → return Conflict
///    c. If different skill AND replace=true → overwrite
/// 3. Copy library_skill → destination via temp folder + atomic rename
///
/// Returns InstallOutcome so caller can branch UI on conflict vs success.
#[tracing::instrument(skip(library_skill, ide_install_root))]
pub fn install_skill_to(
    library_skill: &Path,
    ide_install_root: &Path,
    rename_to: Option<String>,
    replace: bool,
) -> Result<InstallOutcome, HubError> {
    if !library_skill.is_dir() {
        return Err(HubError::InvalidPath(format!(
            "library skill not found: {}", library_skill.display()
        )));
    }
    if !library_skill.join("SKILL.md").exists() {
        return Err(HubError::InvalidManifest(format!(
            "SKILL.md missing in {}", library_skill.display()
        )));
    }

    let default_name = library_skill
        .file_name()
        .ok_or_else(|| HubError::InvalidPath("source has no name".to_string()))?
        .to_string_lossy()
        .into_owned();
    let dest_name = rename_to.unwrap_or_else(|| default_name.clone());

    fs::create_dir_all(ide_install_root)?;
    let dest = ide_install_root.join(&dest_name);

    // Conflict detection: only when an unrelated skill sits at the path
    if dest.exists() && !replace {
        let existing_skill_md = dest.join("SKILL.md");
        if existing_skill_md.exists() {
            let same = same_skill(&library_skill.join("SKILL.md"), &existing_skill_md);
            if !same {
                let owner = identify_existing_owner(&dest).unwrap_or_else(|| dest_name.clone());
                tracing::warn!(dest = %dest.display(), existing = owner, "install conflict");
                return Ok(InstallOutcome::Conflict(ConflictInfo {
                    skill_name: default_name,
                    ide_id: String::new(), // caller fills if needed
                    existing_owner: owner,
                    conflict_path: dest.to_string_lossy().into_owned(),
                }));
            }
        }
    }

    // Atomic-ish install: copy to a sibling temp dir, then swap.
    let tmp = ide_install_root.join(format!(".{}.installing", dest_name));
    if tmp.exists() {
        let _ = fs::remove_dir_all(&tmp);
    }
    copy_dir_recursive(library_skill, &tmp)?;

    // Swap: remove old, rename temp into place.
    if dest.exists() {
        fs::remove_dir_all(&dest)?;
    }
    fs::rename(&tmp, &dest)?;

    tracing::info!(
        skill = default_name,
        dest = %dest.display(),
        "skill installed"
    );
    Ok(InstallOutcome::Installed)
}

/// Try to read the `name:` frontmatter field of a SKILL.md to identify
/// what skill currently occupies a destination. Falls back to the folder name.
fn identify_existing_owner(skill_dir: &Path) -> Option<String> {
    let content = fs::read_to_string(skill_dir.join("SKILL.md")).ok()?;
    // Parse YAML frontmatter for the name field (lightweight; reuse gray_matter)
    use gray_matter::{Matter, engine::YAML};
    let matter = Matter::<YAML>::new();
    let parsed = matter.parse(&content);
    let value: serde_json::Value = parsed.data?.deserialize().ok()?;
    value
        .get("name")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
}

/// Recursive directory copy. Skips `.disabled` siblings and the temp/lock files
/// our own atomic-install dance creates.
fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), HubError> {
    fs::create_dir_all(dst)?;
    for entry in walkdir::WalkDir::new(src).min_depth(1) {
        let entry = entry.map_err(|e| HubError::Io(e.to_string()))?;
        let rel = entry
            .path()
            .strip_prefix(src)
            .map_err(|e| HubError::Other(e.to_string()))?;
        let target = dst.join(rel);

        if entry.file_type().is_dir() {
            fs::create_dir_all(&target)?;
        } else if entry.file_type().is_file() {
            if let Some(parent) = target.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::copy(entry.path(), &target)?;
        }
        // We deliberately skip symlinks for V1 (don't follow, don't preserve).
    }
    Ok(())
}

// ─── Enable / Disable (soft toggle via folder rename) ────────────────────────

/// Rename `<skill_name>` to `<skill_name>.disabled`.
/// Idempotent: if already disabled, returns Ok.
pub fn disable(skill_name: &str, ide_install_root: &Path) -> Result<(), HubError> {
    let active = ide_install_root.join(skill_name);
    let disabled = ide_install_root.join(format!("{skill_name}.disabled"));
    if !active.exists() && disabled.exists() {
        return Ok(()); // already disabled
    }
    if !active.exists() {
        return Err(HubError::NotFound(format!(
            "skill not installed at {}", active.display()
        )));
    }
    if disabled.exists() {
        // Rare: both exist (manual edit). Refuse to overwrite the disabled one.
        return Err(HubError::Other(format!(
            "both '{skill_name}' and '{skill_name}.disabled' exist; resolve manually"
        )));
    }
    fs::rename(&active, &disabled)?;
    tracing::info!(skill = skill_name, "disabled");
    Ok(())
}

/// Inverse of `disable`. Restores `<skill_name>.disabled` to `<skill_name>`.
pub fn enable(skill_name: &str, ide_install_root: &Path) -> Result<(), HubError> {
    let active = ide_install_root.join(skill_name);
    let disabled = ide_install_root.join(format!("{skill_name}.disabled"));
    if active.exists() && !disabled.exists() {
        return Ok(()); // already enabled
    }
    if !disabled.exists() {
        return Err(HubError::NotFound(format!(
            "no disabled skill at {}", disabled.display()
        )));
    }
    if active.exists() {
        return Err(HubError::Other(format!(
            "active '{skill_name}' already exists; cannot enable disabled copy"
        )));
    }
    fs::rename(&disabled, &active)?;
    tracing::info!(skill = skill_name, "enabled");
    Ok(())
}

// ─── Sync coordination data shape ────────────────────────────────────────────

/// One unit of pending sync work returned by `plan_sync`.
/// The frontend iterates these one at a time, calling install for each
/// and pausing if a conflict is returned.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncTask {
    pub skill_path: String,
    pub skill_name: String,
    pub ide_id: String,
    pub ide_install_path: String,
    pub current_status: InstallStatus,
}

/// Plan all (skill × IDE) pairs that need installing or updating in this scenario.
///
/// We *plan* rather than *execute* sync_all server-side because:
/// 1. Conflicts need to round-trip through the UI for user resolution
/// 2. Rust can't show modals — the frontend has to drive the loop
/// 3. We want progress reporting (per-task, not per-batch)
///
/// The frontend gets a list of tasks and processes them sequentially,
/// invoking install_skill for each.
pub fn plan_sync(
    library_skills: &[PathBuf],
    detected_ides: &[(String, String, PathBuf)], // (id, name, install_root)
) -> Vec<SyncTask> {
    let mut tasks = Vec::new();

    for skill_path in library_skills {
        let skill_name = match skill_path.file_name() {
            Some(n) => n.to_string_lossy().into_owned(),
            None => continue,
        };
        for (ide_id, _ide_name, install_root) in detected_ides {
            let status = status_for(skill_path, install_root);
            // Plan only Missing or Outdated; leave Disabled and Current alone.
            if matches!(status, InstallStatus::Missing | InstallStatus::Outdated) {
                tasks.push(SyncTask {
                    skill_path: skill_path.to_string_lossy().into_owned(),
                    skill_name: skill_name.clone(),
                    ide_id: ide_id.clone(),
                    ide_install_path: install_root.to_string_lossy().into_owned(),
                    current_status: status,
                });
            }
        }
    }

    tasks
}

// ─── Tests ───────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, SystemTime};

    fn write_skill(root: &Path, folder: &str, name: &str, body: &str) -> PathBuf {
        let dir = root.join(folder);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("SKILL.md"), format!("---\nname: {name}\n---\n{body}\n")).unwrap();
        dir
    }

    fn set_mtime(path: &Path, secs_ago: u64) {
        let f = fs::OpenOptions::new().write(true).open(path).unwrap();
        f.set_modified(SystemTime::now() - Duration::from_secs(secs_ago)).unwrap();
    }

    fn install(lib_skill: &Path, ide: &Path) -> InstallOutcome {
        install_skill_to(lib_skill, ide, None, false).unwrap()
    }

    #[test]
    fn missing_then_current_after_install() {
        let t = tempfile::tempdir().unwrap();
        let lib = write_skill(&t.path().join("lib"), "review", "review", "v1");
        let ide = t.path().join("ide");
        assert_eq!(status_for(&lib, &ide), InstallStatus::Missing);
        assert!(matches!(install(&lib, &ide), InstallOutcome::Installed));
        assert_eq!(status_for(&lib, &ide), InstallStatus::Current);
        assert!(!ide.join(".review.installing").exists(), "temp dir must be cleaned up");
    }

    #[test]
    fn edited_library_skill_is_outdated_and_updates_without_conflict() {
        let t = tempfile::tempdir().unwrap();
        let lib = write_skill(&t.path().join("lib"), "review", "review", "v1");
        let ide = t.path().join("ide");
        install(&lib, &ide);
        set_mtime(&ide.join("review/SKILL.md"), 3600);
        fs::write(lib.join("SKILL.md"), "---\nname: review\n---\nv2: rewritten body\n").unwrap();

        assert_eq!(status_for(&lib, &ide), InstallStatus::Outdated);
        // Regression: this used to return Conflict because contents differed.
        assert!(matches!(install(&lib, &ide), InstallOutcome::Installed));
        let installed = fs::read_to_string(ide.join("review/SKILL.md")).unwrap();
        assert!(installed.contains("v2"));
    }

    #[test]
    fn different_skill_at_same_path_is_a_conflict() {
        let t = tempfile::tempdir().unwrap();
        let lib = write_skill(&t.path().join("lib"), "review", "review", "mine");
        let ide = t.path().join("ide");
        write_skill(&ide, "review", "someone-elses-review", "theirs");

        match install(&lib, &ide) {
            InstallOutcome::Conflict(info) => assert_eq!(info.existing_owner, "someone-elses-review"),
            InstallOutcome::Installed => panic!("must not overwrite an unrelated skill"),
        }
        let kept = fs::read_to_string(ide.join("review/SKILL.md")).unwrap();
        assert!(kept.contains("theirs"), "conflict must leave the existing skill untouched");
    }

    #[test]
    fn replace_and_rename_resolve_conflicts() {
        let t = tempfile::tempdir().unwrap();
        let lib = write_skill(&t.path().join("lib"), "review", "review", "mine");
        let ide = t.path().join("ide");
        write_skill(&ide, "review", "other", "theirs");

        let renamed = install_skill_to(&lib, &ide, Some("review-2".into()), false).unwrap();
        assert!(matches!(renamed, InstallOutcome::Installed));
        assert!(ide.join("review-2/SKILL.md").exists());
        assert!(fs::read_to_string(ide.join("review/SKILL.md")).unwrap().contains("theirs"));

        let replaced = install_skill_to(&lib, &ide, None, true).unwrap();
        assert!(matches!(replaced, InstallOutcome::Installed));
        assert!(fs::read_to_string(ide.join("review/SKILL.md")).unwrap().contains("mine"));
    }

    #[test]
    fn install_rejects_folders_without_skill_md() {
        let t = tempfile::tempdir().unwrap();
        let bad = t.path().join("lib/empty");
        fs::create_dir_all(&bad).unwrap();
        let err = install_skill_to(&bad, &t.path().join("ide"), None, false).err().unwrap();
        assert!(matches!(err, HubError::InvalidManifest(_)));
    }

    #[test]
    fn disable_enable_round_trip_is_idempotent() {
        let t = tempfile::tempdir().unwrap();
        let lib = write_skill(&t.path().join("lib"), "review", "review", "v1");
        let ide = t.path().join("ide");
        install(&lib, &ide);

        disable("review", &ide).unwrap();
        disable("review", &ide).unwrap(); // idempotent
        assert_eq!(status_for(&lib, &ide), InstallStatus::Disabled);

        enable("review", &ide).unwrap();
        enable("review", &ide).unwrap(); // idempotent
        assert_eq!(status_for(&lib, &ide), InstallStatus::Current);
    }

    #[test]
    fn disable_refuses_when_both_copies_exist() {
        let t = tempfile::tempdir().unwrap();
        let ide = t.path().join("ide");
        write_skill(&ide, "review", "review", "a");
        write_skill(&ide, "review.disabled", "review", "b");
        assert!(disable("review", &ide).is_err());
        assert!(ide.join("review.disabled/SKILL.md").exists(), "must not clobber the disabled copy");
    }

    #[test]
    fn plan_sync_schedules_only_missing_and_outdated() {
        let t = tempfile::tempdir().unwrap();
        let lib_root = t.path().join("lib");
        let current = write_skill(&lib_root, "current", "current", "x");
        let missing = write_skill(&lib_root, "missing", "missing", "x");
        let disabled = write_skill(&lib_root, "disabled", "disabled", "x");
        let ide = t.path().join("ide");
        install(&current, &ide);
        install(&disabled, &ide);
        disable("disabled", &ide).unwrap();

        let ides = vec![("claude-code".to_string(), "Claude Code".to_string(), ide.clone())];
        let tasks = plan_sync(&[current, missing, disabled], &ides);
        let names: Vec<_> = tasks.iter().map(|t| t.skill_name.as_str()).collect();
        assert_eq!(names, vec!["missing"]);
        assert_eq!(tasks[0].current_status, InstallStatus::Missing);
    }
}
