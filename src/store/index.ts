import { create } from "zustand";
import type { Config, DetectedIde, SkillMeta, Theme } from "../types";
import {
  writeConfig as writeConfigCmd,
  detectIdes as detectIdesCmd,
  scanLibrary,
} from "../lib/invoke";

interface AppStore {
  config: Config | null;
  detectedIdes: DetectedIde[];
  librarySkills: SkillMeta[];
  bootstrapError: string | null;

  setConfig: (config: Config) => void;
  setDetectedIdes: (ides: DetectedIde[]) => void;
  setLibrarySkills: (skills: SkillMeta[]) => void;
  setBootstrapError: (err: string | null) => void;

  patchConfig: (mutator: (cfg: Config) => void) => Promise<void>;
  refreshIdes: () => Promise<void>;
  refreshLibrary: () => Promise<void>;

  // Derived (call as functions — they read from config which is reactive)
  theme: () => Theme;
  activeScenario: () => string;
  scenarioSkills: () => string[] | null;
}

export const useAppStore = create<AppStore>((set, get) => ({
  config: null,
  detectedIdes: [],
  librarySkills: [],
  bootstrapError: null,

  setConfig: (config) => set({ config }),
  setDetectedIdes: (ides) => set({ detectedIdes: ides }),
  setLibrarySkills: (skills) => set({ librarySkills: skills }),
  setBootstrapError: (err) => set({ bootstrapError: err }),

  patchConfig: async (mutator) => {
    const prev = get().config;
    if (!prev) return;
    const next: Config = structuredClone(prev);
    mutator(next);
    set({ config: next });
    try {
      await writeConfigCmd(next);
    } catch (err) {
      set({ config: prev });
      throw err;
    }
  },

  refreshIdes: async () => {
    const cfg = get().config;
    if (!cfg) return;
    try {
      const ides = await detectIdesCmd(
        cfg.settings.ide_overrides,
        cfg.settings.custom_ides ?? []
      );
      set({ detectedIdes: ides });
    } catch (err) {
      console.error("refreshIdes failed:", err);
    }
  },

  refreshLibrary: async () => {
    const cfg = get().config;
    if (!cfg) return;
    try {
      const skills = await scanLibrary(cfg.settings.library_path);
      set({ librarySkills: skills });
    } catch (err) {
      console.error("refreshLibrary failed:", err);
    }
  },

  theme: () => get().config?.settings.theme ?? "system",
  activeScenario: () => get().config?.settings.default_scenario ?? "All Skills",
  scenarioSkills: () => {
    const cfg = get().config;
    if (!cfg) return null;
    return cfg.scenarios[cfg.settings.default_scenario] ?? null;
  },
}));
