use serde::{Deserialize, Serialize};

/// Validation severity for a skill.
#[derive(Debug, Clone, Serialize, Deserialize)]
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
#[derive(Debug, Serialize, Deserialize)]
pub struct SkillSourceMeta {
    pub source_type: String,
    pub source_url: Option<String>,
    pub source_ref: Option<String>,
    pub source_commit: Option<String>,
    pub imported_at: String,
    pub validation_status: String,
    pub validation_messages: Vec<String>,
}
