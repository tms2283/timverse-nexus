use std::path::PathBuf;
use std::collections::HashMap;
use serde::Serialize;
use crate::config::CustomIde;

/// One entry per supported IDE.
/// Adding an IDE in V2: add a struct here. No core logic changes elsewhere.
#[derive(Debug, Clone, Serialize)]
pub struct IdeAdapter {
    pub id: &'static str,
    pub name: &'static str,
    /// Parent directories to probe in order. The first one that exists wins.
    pub candidate_paths: Vec<PathBuf>,
    /// Subdirectory under the detected parent where skills go. May be "".
    pub skills_subdir: &'static str,
}

/// Result of detection — sent to the frontend.
#[derive(Debug, Clone, Serialize)]
pub struct DetectedIde {
    pub id: String,
    pub name: String,
    pub install_path: String,
    pub detected: bool,
}

/// Build the adapter list at runtime so we can compute home/appdata paths.
pub fn all_adapters() -> Vec<IdeAdapter> {
    let home = dirs::home_dir().unwrap_or_default();
    let appdata = dirs::config_dir().unwrap_or_default(); // Windows: %APPDATA% / Roaming
    let appdata_local = dirs::config_local_dir().unwrap_or_default(); // Windows: %LOCALAPPDATA%

    vec![
        IdeAdapter {
            id: "antigravity",
            name: "Antigravity",
            candidate_paths: vec![
                home.join(".gemini").join("antigravity"),
            ],
            skills_subdir: "skills",
        },
        IdeAdapter {
            id: "gemini-cli",
            name: "Gemini CLI",
            // Detects via ~/.gemini/ (shared parent with Antigravity, but distinct subdir).
            // Skills go into ~/.gemini/skills/ — separate from ~/.gemini/antigravity/skills/.
            // The .agents/skills/ workspace alias is handled by Project Workspaces.
            candidate_paths: vec![
                home.join(".gemini"),
            ],
            skills_subdir: "skills",
        },
        IdeAdapter {
            id: "hermes",
            name: "Hermes",
            // NousResearch Hermes (github.com/NousResearch/hermes-agent).
            // Global skills live in ~/.hermes/skills/
            // Project-local skills/ are handled by Project Workspaces.
            candidate_paths: vec![home.join(".hermes")],
            skills_subdir: "skills",
        },
        IdeAdapter {
            id: "claude-code",
            name: "Claude Code",
            candidate_paths: vec![home.join(".claude")],
            skills_subdir: "skills",
        },
        IdeAdapter {
            id: "claude-desktop",
            name: "Claude Desktop",
            candidate_paths: vec![
                appdata.join("Claude"),
                home.join(".config").join("Claude"),
                home.join("Library").join("Application Support").join("Claude"),
            ],
            skills_subdir: "skills",
        },
        IdeAdapter {
            id: "cursor",
            name: "Cursor",
            candidate_paths: vec![home.join(".cursor")],
            skills_subdir: "rules",
        },
        IdeAdapter {
            id: "codex",
            name: "Codex CLI",
            candidate_paths: vec![home.join(".codex")],
            skills_subdir: "",
        },
        IdeAdapter {
            id: "windsurf",
            name: "Windsurf",
            candidate_paths: vec![
                home.join(".windsurf"),
                appdata.join("Windsurf"),
            ],
            skills_subdir: "rules",
        },
        IdeAdapter {
            id: "vscode-copilot",
            name: "VS Code + Copilot",
            candidate_paths: vec![
                home.join(".vscode"),
                appdata.join("Code"),
            ],
            skills_subdir: "",
        },
        IdeAdapter {
            id: "cline",
            name: "Cline",
            candidate_paths: vec![
                appdata.join("Code").join("User").join("globalStorage").join("saoudrizwan.claude-dev"),
                appdata_local.join("Code").join("User").join("globalStorage").join("saoudrizwan.claude-dev"),
            ],
            skills_subdir: "",
        },
        IdeAdapter {
            id: "roocode",
            name: "RooCode",
            candidate_paths: vec![
                home.join(".roo"),
                appdata.join("Code").join("User").join("globalStorage").join("rooveterinaryinc.roo-cline"),
            ],
            skills_subdir: "",
        },
    ]
}

/// Probe candidate paths and apply user overrides; then append user-defined custom IDEs.
/// Override paths are interpreted as the parent dir; skills_subdir is appended.
/// Custom IDE paths are taken verbatim (user supplies the full install path).
#[tracing::instrument(skip_all)]
pub fn detect(overrides: &HashMap<String, String>, custom_ides: &[CustomIde]) -> Vec<DetectedIde> {
    let mut detected = Vec::new();
    let adapters = all_adapters();

    for adapter in &adapters {
        // 1. Manual override wins
        if let Some(override_path) = overrides.get(adapter.id) {
            let parent = PathBuf::from(override_path);
            let install_path = if adapter.skills_subdir.is_empty() {
                parent
            } else {
                parent.join(adapter.skills_subdir)
            };
            tracing::debug!(ide = adapter.id, "using manual override");
            detected.push(DetectedIde {
                id: adapter.id.to_string(),
                name: adapter.name.to_string(),
                install_path: install_path.to_string_lossy().into_owned(),
                detected: true,
            });
            continue;
        }

        // 2. Probe candidates
        let found = adapter
            .candidate_paths
            .iter()
            .find(|p| p.exists());

        if let Some(parent) = found {
            let install_path = if adapter.skills_subdir.is_empty() {
                parent.clone()
            } else {
                parent.join(adapter.skills_subdir)
            };
            tracing::debug!(ide = adapter.id, path = %install_path.display(), "detected");
            detected.push(DetectedIde {
                id: adapter.id.to_string(),
                name: adapter.name.to_string(),
                install_path: install_path.to_string_lossy().into_owned(),
                detected: true,
            });
        }
    }

    // 3. Append custom (user-defined) IDEs.
    // detected = whether the path actually exists today.
    for c in custom_ides {
        let exists = std::path::Path::new(&c.install_path).exists();
        detected.push(DetectedIde {
            id: c.id.clone(),
            name: c.name.clone(),
            install_path: c.install_path.clone(),
            detected: exists,
        });
    }

    tracing::info!(count = detected.len(), "IDE detection complete");
    detected
}
