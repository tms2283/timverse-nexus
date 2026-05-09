// Typed wrappers around Tauri's invoke()
// Each function mirrors a Tauri command in src-tauri/src/lib.rs
import { invoke } from "@tauri-apps/api/core";
import type {
  Config,
  CustomIde,
  DetectedIde,
  SkillMeta,
  SkillDetail,
  InstallStatusEntry,
  ConflictInfo,
  MarketplaceSkill,
} from "../types";

// ─── Config ──────────────────────────────────────────────────────────────────
export const readConfig = () => invoke<Config>("read_config");
export const writeConfig = (config: Config) => invoke<void>("write_config", { config });

// ─── IDEs ────────────────────────────────────────────────────────────────────
export const detectIdes = (
  ideOverrides: Record<string, string>,
  customIdes: CustomIde[]
) => invoke<DetectedIde[]>("detect_ides", { ideOverrides, customIdes });

// ─── Library ─────────────────────────────────────────────────────────────────
export const scanLibrary = (libraryPath: string) =>
  invoke<SkillMeta[]>("scan_library", { libraryPath });

export const readSkill = (skillPath: string) =>
  invoke<SkillDetail>("read_skill", { skillPath });

export const writeSkill = (skillPath: string, content: string) =>
  invoke<void>("write_skill", { skillPath, content });

export const addAsset = (skillPath: string, srcPath: string) =>
  invoke<void>("add_asset", { skillPath, srcPath });

export const validateSkill = (skillPath: string) =>
  invoke<{ status: string; messages: string[] }>("validate_skill", { skillPath });

// ─── Install ─────────────────────────────────────────────────────────────────
export const getInstallStatus = (libraryPath: string, ideIds: string[]) =>
  invoke<InstallStatusEntry[]>("get_install_status", { libraryPath, ideIds });

export const installSkill = (skillPath: string, ideInstallPath: string, renameTo?: string) =>
  invoke<ConflictInfo | null>("install_skill", { skillPath, ideInstallPath, renameTo });

export const enableSkill = (skillName: string, ideInstallPath: string) =>
  invoke<void>("enable_skill", { skillName, ideInstallPath });

export const disableSkill = (skillName: string, ideInstallPath: string) =>
  invoke<void>("disable_skill", { skillName, ideInstallPath });

export const syncAll = (scenarioName: string) =>
  invoke<ConflictInfo | null>("sync_all", { scenarioName });

// ─── Marketplace ─────────────────────────────────────────────────────────────
export const fetchMarketplace = (sourceId: string) =>
  invoke<MarketplaceSkill[]>("fetch_marketplace", { sourceId });

export const fetchSkillPreview = (sourceId: string, skillPath: string) =>
  invoke<string>("fetch_skill_preview", { sourceId, skillPath });

export const downloadSkill = (sourceId: string, skillPath: string) =>
  invoke<void>("download_skill", { sourceId, skillPath });

export const importFromUrl = (url: string) =>
  invoke<string>("import_from_url", { url });

// ─── Scenarios ───────────────────────────────────────────────────────────────
export const listScenarios = () => invoke<string[]>("list_scenarios");
export const createScenario = (name: string) => invoke<void>("create_scenario", { name });
export const renameScenario = (oldName: string, newName: string) =>
  invoke<void>("rename_scenario", { oldName, newName });
export const deleteScenario = (name: string) => invoke<void>("delete_scenario", { name });
export const addToScenario = (skillName: string, scenario: string) =>
  invoke<void>("add_to_scenario", { skillName, scenario });
export const removeFromScenario = (skillName: string, scenario: string) =>
  invoke<void>("remove_from_scenario", { skillName, scenario });
export const setActiveScenario = (name: string) =>
  invoke<void>("set_active_scenario", { name });

// ─── Projects ────────────────────────────────────────────────────────────────
export const listProjects = () => invoke<{ name: string; path: string; skill_count: number }[]>("list_projects");
export const addProject = (path: string) => invoke<void>("add_project", { path });
export const removeProject = (path: string) => invoke<void>("remove_project", { path });
export const pullToProject = (skillPath: string, projectPath: string) =>
  invoke<void>("pull_to_project", { skillPath, projectPath });
export const pushToLibrary = (skillPath: string, projectPath: string) =>
  invoke<void>("push_to_library", { skillPath, projectPath });

// ─── Migration / Export ──────────────────────────────────────────────────────
export const checkSkillsManager = () => invoke<string | null>("check_skills_manager");
export const importSkillsManager = (smPath: string) =>
  invoke<number>("import_skills_manager", { smPath });
export const exportLibraryZip = (destPath: string) =>
  invoke<void>("export_library_zip", { destPath });
