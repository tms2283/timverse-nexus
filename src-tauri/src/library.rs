use std::path::{Path, PathBuf};
use std::fs;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use gray_matter::{Matter, engine::YAML};

use crate::error::HubError;

// ─── Types (mirrors src/types/index.ts) ──────────────────────────────────────

/// Validation severity for a skill.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ValidationStatus {
    Ok,
    Warning,
    Error,
}

/// Lightweight metadata for one skill — what shows up on a Library card.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SkillMeta {
    pub name: String,
    pub path: String,
    pub modified_at: i64,
    pub has_assets: bool,
    pub tags: Vec<String>,
    pub validation_status: ValidationStatus,
    pub validation_messages: Vec<String>,
    pub source_type: Option<String>,
    pub source_url: Option<String>,
}

/// Full skill detail — markdown body + asset list + source metadata.
#[derive(Debug, Serialize, Deserialize)]
pub struct SkillDetail {
    pub markdown: String,
    pub assets: Vec<AssetFile>,
    pub meta: Option<SkillSourceMeta>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AssetFile {
    pub name: String,
    pub path: String,
    pub size: u64,
}

/// Contents of `.skill-meta.json`. Foundation for V2 update detection.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SkillSourceMeta {
    pub source_type: String,
    pub source_url: Option<String>,
    pub source_ref: Option<String>,
    pub source_commit: Option<String>,
    pub imported_at: String,
    pub validation_status: String,
    pub validation_messages: Vec<String>,
}

/// Validation result returned on its own from validate_skill().
#[derive(Debug, Serialize, Deserialize)]
pub struct ValidationResult {
    pub status: ValidationStatus,
    pub messages: Vec<String>,
    pub tags: Vec<String>,
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

fn unix_seconds(t: SystemTime) -> i64 {
    t.duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn read_meta_file(skill_path: &Path) -> Option<SkillSourceMeta> {
    let meta_path = skill_path.join(".skill-meta.json");
    let content = fs::read_to_string(&meta_path).ok()?;
    serde_json::from_str(&content).ok()
}

// ─── Validation ──────────────────────────────────────────────────────────────

/// Validate a single skill folder. Reads SKILL.md, parses frontmatter,
/// returns severity + messages + extracted tags.
///
/// Side-effect-free: NEVER writes to disk. The caller decides whether to
/// persist results into `.skill-meta.json`.
pub fn validate(skill_path: &Path) -> ValidationResult {
    let skill_md = skill_path.join("SKILL.md");
    if !skill_md.exists() {
        return ValidationResult {
            status: ValidationStatus::Error,
            messages: vec!["Missing SKILL.md".to_string()],
            tags: vec![],
        };
    }

    let content = match fs::read_to_string(&skill_md) {
        Ok(c) => c,
        Err(e) => {
            return ValidationResult {
                status: ValidationStatus::Error,
                messages: vec![format!("Cannot read SKILL.md: {e}")],
                tags: vec![],
            };
        }
    };

    let matter = Matter::<YAML>::new();
    let parsed = matter.parse(&content);

    let mut messages = Vec::new();
    let mut status = ValidationStatus::Ok;
    let mut tags: Vec<String> = vec![];

    let Some(data) = parsed.data else {
        return ValidationResult {
            status: ValidationStatus::Warning,
            messages: vec!["No YAML frontmatter".to_string()],
            tags: vec![],
        };
    };

    // gray_matter returns a Pod; deserialize into a serde_json::Value for ergonomic access
    let value: serde_json::Value = match data.deserialize() {
        Ok(v) => v,
        Err(e) => {
            return ValidationResult {
                status: ValidationStatus::Error,
                messages: vec![format!("Invalid YAML frontmatter: {e}")],
                tags: vec![],
            };
        }
    };

    // Required fields
    let name_present = value.get("name").and_then(|v| v.as_str()).map(|s| !s.is_empty()).unwrap_or(false);
    let desc_present = value.get("description").and_then(|v| v.as_str()).map(|s| !s.is_empty()).unwrap_or(false);

    if !name_present {
        messages.push("Missing required field: name".to_string());
        status = ValidationStatus::Error;
    }
    if !desc_present {
        messages.push("Missing recommended field: description".to_string());
        if status == ValidationStatus::Ok {
            status = ValidationStatus::Warning;
        }
    }

    // Extract tags from frontmatter (string array, optional)
    if let Some(arr) = value.get("tags").and_then(|v| v.as_array()) {
        tags = arr.iter()
            .filter_map(|t| t.as_str().map(|s| s.to_string()))
            .collect();
    }

    ValidationResult { status, messages, tags }
}

// ─── Library scan ────────────────────────────────────────────────────────────

/// Walk the library root and return one SkillMeta per skill folder.
/// A skill folder = any direct subdirectory of library_path containing SKILL.md.
/// (We intentionally do NOT recurse — skills are flat under library_path.)
#[tracing::instrument]
pub fn scan(library_path: &Path) -> Result<Vec<SkillMeta>, HubError> {
    if !library_path.exists() {
        tracing::warn!(path = %library_path.display(), "library path does not exist; returning empty");
        return Ok(vec![]);
    }

    let entries = fs::read_dir(library_path)?;
    let mut skills: Vec<SkillMeta> = Vec::new();

    for entry_result in entries {
        let entry = match entry_result {
            Ok(e) => e,
            Err(e) => {
                tracing::warn!(error = %e, "skipping unreadable entry");
                continue;
            }
        };

        let path = entry.path();
        if !path.is_dir() { continue; }

        let skill_md = path.join("SKILL.md");
        if !skill_md.exists() { continue; }

        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') { continue; } // hidden folders

        // modified_at: latest of SKILL.md and the folder itself
        let modified_at = fs::metadata(&skill_md)
            .and_then(|m| m.modified())
            .map(unix_seconds)
            .unwrap_or(0);

        let has_assets = path.join("assets").is_dir();
        let validation = validate(&path);
        let source = read_meta_file(&path);

        skills.push(SkillMeta {
            name,
            path: path.to_string_lossy().into_owned(),
            modified_at,
            has_assets,
            tags: validation.tags,
            validation_status: validation.status,
            validation_messages: validation.messages,
            source_type: source.as_ref().map(|m| m.source_type.clone()),
            source_url: source.and_then(|m| m.source_url),
        });
    }

    // Sort by name for stable output
    skills.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    tracing::info!(count = skills.len(), "library scan complete");
    Ok(skills)
}

// ─── Single-skill detail ────────────────────────────────────────────────────

#[tracing::instrument]
pub fn read_detail(skill_path: &Path) -> Result<SkillDetail, HubError> {
    let skill_md = skill_path.join("SKILL.md");
    if !skill_md.exists() {
        return Err(HubError::NotFound(format!("SKILL.md not found in {}", skill_path.display())));
    }

    let markdown = fs::read_to_string(&skill_md)?;

    let mut assets: Vec<AssetFile> = vec![];
    let assets_dir = skill_path.join("assets");
    if assets_dir.is_dir() {
        for entry in walkdir::WalkDir::new(&assets_dir).max_depth(1).min_depth(1) {
            let entry = match entry {
                Ok(e) => e,
                Err(_) => continue,
            };
            if !entry.file_type().is_file() { continue; }
            let p = entry.path();
            let size = fs::metadata(p).map(|m| m.len()).unwrap_or(0);
            assets.push(AssetFile {
                name: p.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default(),
                path: p.to_string_lossy().into_owned(),
                size,
            });
        }
        assets.sort_by(|a, b| a.name.cmp(&b.name));
    }

    let meta = read_meta_file(skill_path);

    Ok(SkillDetail { markdown, assets, meta })
}

// ─── Asset add ───────────────────────────────────────────────────────────────

/// Copy a file into the skill's assets/ folder. Creates assets/ if missing.
/// Refuses to overwrite an existing file with the same name.
#[tracing::instrument]
pub fn add_asset_to_skill(skill_path: &Path, src_file: &Path) -> Result<PathBuf, HubError> {
    if !skill_path.is_dir() {
        return Err(HubError::InvalidPath(format!("skill path is not a directory: {}", skill_path.display())));
    }
    if !src_file.is_file() {
        return Err(HubError::NotFound(format!("source file not found: {}", src_file.display())));
    }

    let assets_dir = skill_path.join("assets");
    fs::create_dir_all(&assets_dir)?;

    let filename = src_file
        .file_name()
        .ok_or_else(|| HubError::InvalidPath("source has no filename".to_string()))?;

    let dest = assets_dir.join(filename);
    if dest.exists() {
        return Err(HubError::Other(format!(
            "asset '{}' already exists in this skill",
            filename.to_string_lossy()
        )));
    }

    fs::copy(src_file, &dest)?;
    tracing::info!(dest = %dest.display(), "asset added");
    Ok(dest)
}
