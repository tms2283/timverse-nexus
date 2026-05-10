// Shared TypeScript types — mirrors Rust structs in src-tauri/src/

export type InstallStatus = "current" | "outdated" | "disabled" | "missing";
export type ValidationStatus = "ok" | "warning" | "error";
export type Theme = "light" | "dark" | "system";

// ─── Config ─────────────────────────────────────────────────────────────────

export interface Config {
  settings: AppSettings;
  scenarios: Record<string, string[] | null>;
  marketplace_sources: MarketplaceSourceConfig[];
  migration_skipped: boolean;
}

export interface AppSettings {
  library_path: string;
  theme: Theme;
  default_scenario: string;
  ide_overrides: Record<string, string>;
  custom_ides: CustomIde[];
  projects: ProjectEntry[];
}

export interface CustomIde {
  id: string;
  name: string;
  install_path: string;
}

export interface MarketplaceSourceConfig {
  id: string;
  name: string;
  type: "github" | "skillsmp" | "skillssh" | "web";
  enabled: boolean;
  repo?: string;
  branch?: string;
  browse_url?: string;
  api_key?: string;
}

export interface ProjectEntry {
  name: string;
  path: string;
  registered_at: string;
}

// ─── IDEs ────────────────────────────────────────────────────────────────────

export interface DetectedIde {
  id: string;
  name: string;
  install_path: string;
  detected: boolean;
}

// ─── Library ─────────────────────────────────────────────────────────────────

export interface SkillMeta {
  name: string;
  path: string;
  modified_at: number;
  has_assets: boolean;
  tags: string[];
  validation_status: ValidationStatus;
  validation_messages: string[];
  source_type?: string;
  source_url?: string;
}

export interface SkillDetail {
  markdown: string;
  assets: AssetFile[];
  meta: SkillSourceMeta | null;
}

export interface AssetFile {
  name: string;
  path: string;
  size: number;
}

export interface SkillSourceMeta {
  source_type: string;
  source_url?: string;
  source_ref?: string;
  source_commit?: string;
  imported_at: string;
  validation_status: string;
  validation_messages: string[];
}

// ─── Install ─────────────────────────────────────────────────────────────────

export interface InstallStatusEntry {
  skill_name: string;
  ide_id: string;
  status: InstallStatus;
}

export interface ConflictInfo {
  skill_name: string;
  ide_id: string;
  existing_owner: string;
  conflict_path: string;
}

// ─── Marketplace ─────────────────────────────────────────────────────────────

export interface MarketplaceSkill {
  name: string;
  path_in_repo: string;
  has_assets: boolean;
  description?: string;
}
