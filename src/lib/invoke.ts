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
export const writeConfig = (config: Config) => invoke<void>("write_config", { cfg: config });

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
  invoke<string>("add_asset", { skillPath, srcPath });

export const validateSkill = (skillPath: string) =>
  invoke<{ status: string; messages: string[]; tags: string[] }>("validate_skill", { skillPath });

// ─── Install ─────────────────────────────────────────────────────────────────
/** ide_targets is an array of [ide_id, install_path] tuples */
export const getInstallStatus = (libraryPath: string, ideTargets: [string, string][]) =>
  invoke<InstallStatusEntry[]>("get_install_status", { libraryPath, ideTargets });

export const installSkill = (
  skillPath: string,
  ideInstallPath: string,
  renameTo?: string,
  replace?: boolean,
) =>
  invoke<ConflictInfo | null>("install_skill", { skillPath, ideInstallPath, renameTo, replace });

export const enableSkill = (skillName: string, ideInstallPath: string) =>
  invoke<void>("enable_skill", { skillName, ideInstallPath });

export const disableSkill = (skillName: string, ideInstallPath: string) =>
  invoke<void>("disable_skill", { skillName, ideInstallPath });

export interface SyncTask {
  skill_path: string;
  skill_name: string;
  ide_id: string;
  ide_install_path: string;
  current_status: "current" | "outdated" | "disabled" | "missing";
}

/** Returns the list of (skill, IDE) installs needed for the active scenario.
 *  The frontend iterates and calls installSkill for each, pausing on conflict. */
export const planSync = (
  libraryPath: string,
  scenarioSkills: string[] | null,
  ideTargets: [string, string][],
) => invoke<SyncTask[]>("plan_sync", { libraryPath, scenarioSkills, ideTargets });

/** Legacy/no-op kept for command-list compatibility. Use planSync instead. */
export const syncAll = (scenarioName: string) =>
  invoke<ConflictInfo | null>("sync_all", { scenarioName });

// ─── Marketplace ─────────────────────────────────────────────────────────────
export const fetchMarketplace = (sourceId: string) =>
  invoke<MarketplaceSkill[]>("fetch_marketplace", { sourceId });

export const fetchSkillPreview = (sourceId: string, skillPath: string) =>
  invoke<string>("fetch_skill_preview", { sourceId, skillPath });

export const downloadSkill = (sourceId: string, skillPath: string) =>
  invoke<string>("download_skill", { sourceId, skillPath });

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
export interface ProjectDetail {
  name: string;
  path: string;
  registered_at: string;
  skill_count: number;
  skills_dir: string | null;
}
export const listProjects = () => invoke<ProjectDetail[]>("list_projects");
export const addProject = (path: string) => invoke<void>("add_project", { path });
export const removeProject = (path: string) => invoke<void>("remove_project", { path });
export const pullToProject = (skillPath: string, projectPath: string) =>
  invoke<string>("pull_to_project", { skillPath, projectPath });
export const pushToLibrary = (projectSkillPath: string) =>
  invoke<string>("push_to_library", { projectSkillPath });

// ─── Migration / Export ──────────────────────────────────────────────────────
export const checkSkillsManager = () => invoke<string | null>("check_skills_manager");
export const importSkillsManager = (smPath: string) =>
  invoke<number>("import_skills_manager", { smPath });
export const exportLibraryZip = (destPath: string) =>
  invoke<void>("export_library_zip", { destPath });
export const getLogDir = () => invoke<string>("get_log_dir");
export const getSourceBrowseUrl = (sourceId: string) =>
  invoke<string | null>("get_source_browse_url", { sourceId });
export const getSourceType = (sourceId: string) =>
  invoke<string>("get_source_type", { sourceId });
export const openInAppBrowser = (url: string, title: string) =>
  invoke<void>("open_in_app_browser", { url, title });
export const searchMarketplace = (sourceId: string, q: string) =>
  invoke<MarketplaceSkill[]>("search_marketplace", { sourceId, q });
export const scanIdeSkills = (ideInstallPath: string, libraryPath: string) =>
  invoke<string[]>("scan_ide_skills", { ideInstallPath, libraryPath });
export const importFromIde = (ideInstallPath: string, libraryPath: string, skillNames: string[]) =>
  invoke<number>("import_from_ide", { ideInstallPath, libraryPath, skillNames });
