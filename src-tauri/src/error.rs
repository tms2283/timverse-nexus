use serde::Serialize;
use thiserror::Error;

/// Typed error returned across all Tauri commands.
/// Serializes to JSON so the frontend receives structured errors, not raw strings.
#[derive(Debug, Error, Serialize)]
#[serde(tag = "kind", content = "detail")]
#[allow(dead_code)] // some variants land in Phase 4+ — declared early for stability
pub enum HubError {
    #[error("Not found: {0}")]
    NotFound(String),

    #[error("Invalid path: {0}")]
    InvalidPath(String),

    #[error("Permission denied: {0}")]
    PermissionDenied(String),

    #[error("Conflict detected")]
    ConflictDetected(ConflictInfo),

    #[error("Network error: {0}")]
    NetworkError(String),

    #[error("Invalid manifest: {0}")]
    InvalidManifest(String),

    #[error("Git error: {0}")]
    Git(String),

    #[error("IO error: {0}")]
    Io(String),

    #[error("{0}")]
    Other(String),
}

impl From<std::io::Error> for HubError {
    fn from(e: std::io::Error) -> Self {
        HubError::Io(e.to_string())
    }
}

impl From<reqwest::Error> for HubError {
    fn from(e: reqwest::Error) -> Self {
        HubError::NetworkError(e.to_string())
    }
}

impl From<serde_json::Error> for HubError {
    fn from(e: serde_json::Error) -> Self {
        HubError::InvalidManifest(e.to_string())
    }
}

impl From<git2::Error> for HubError {
    fn from(e: git2::Error) -> Self {
        HubError::Git(e.to_string())
    }
}

/// Returned when an install would overwrite a file owned by a different skill.
#[derive(Debug, Clone, Serialize, serde::Deserialize)]
pub struct ConflictInfo {
    pub skill_name: String,
    pub ide_id: String,
    pub existing_owner: String,
    pub conflict_path: String,
}
