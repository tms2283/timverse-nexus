import { create } from "zustand";
import type { Config, DetectedIde, SkillMeta, Theme } from "../types";

interface AppStore {
  // Data
  config: Config | null;
  detectedIdes: DetectedIde[];
  librarySkills: SkillMeta[];
  activeScenario: string;

  // UI
  theme: Theme;
  sidebarOpen: boolean;

  // Setters
  setConfig: (config: Config) => void;
  setDetectedIdes: (ides: DetectedIde[]) => void;
  setLibrarySkills: (skills: SkillMeta[]) => void;
  setActiveScenario: (scenario: string) => void;
  setTheme: (theme: Theme) => void;
  setSidebarOpen: (open: boolean) => void;

  // Derived helpers
  scenarioSkills: () => string[] | null;
}

export const useAppStore = create<AppStore>((set, get) => ({
  config: null,
  detectedIdes: [],
  librarySkills: [],
  activeScenario: "All Skills",
  theme: "system",
  sidebarOpen: true,

  setConfig: (config) => {
    set({
      config,
      theme: config.settings.theme as Theme,
      activeScenario: config.settings.default_scenario,
    });
  },
  setDetectedIdes: (ides) => set({ detectedIdes: ides }),
  setLibrarySkills: (skills) => set({ librarySkills: skills }),
  setActiveScenario: (scenario) => set({ activeScenario: scenario }),
  setTheme: (theme) => set({ theme }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  scenarioSkills: () => {
    const { config, activeScenario } = get();
    if (!config) return null;
    return config.scenarios[activeScenario] ?? null; // null = all skills
  },
}));
