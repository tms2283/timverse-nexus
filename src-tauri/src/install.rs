use serde::{Deserialize, Serialize};

#[allow(unused_imports)] // re-export consumed by Phase 4 install logic
pub use crate::error::ConflictInfo;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum InstallStatus {
    Current,
    Outdated,
    Disabled,
    Missing,
}

/// One row of the Install Matrix.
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
