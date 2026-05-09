import { create } from "zustand";
import type { Config, DetectedIde, SkillMeta, Theme } from "../types";
import { writeConfig as writeConfigCmd, detectIdes as detectIdesCmd } from "../lib/invoke";

interface AppStore {
  // ─── Source of truth ─────────────────────────────────────────────────────
  /** The single canonical config. Theme, scenario, sources, projects all read from here. */
  config: Config | null;
  /** Latest IDE detection result. Refreshed when config.settings.ide_overrides or custom_ides change. */
  detectedIdes: DetectedIde[];
  librarySkills: SkillMeta[];

  // ─── UI-only ephemeral state ─────────────────────────────────────────────
  bootstrapError: string | null;

  // ─── Setters (raw) ────────────────────────────────────────────────────────
  setConfig: (config: Config) => void;
  setDetectedIdes: (ides: DetectedIde[]) => void;
  setLibrarySkills: (skills: SkillMeta[]) => void;
  setBootstrapError: (err: string | null) => void;

  // ─── Optimistic config patch with persistence + rollback ──────────────────
  /**
   * Mutate the config draft, then persist atomically.
   * Optimistic: applies in-memory immediately so the UI reflects the change.
   * Rolls back on persist failure.
   *
   * Usage:
   *   await patchConfig((cfg) => { cfg.settings.theme = "dark"; });
   */
  patchConfig: (mutator: (cfg: Config) => void) => Promise<void>;

  // ─── IDE detection refresh ────────────────────────────────────────────────
  /** Re-run IDE detection using the current config's overrides + custom IDEs. */
  refreshIdes: () => Promise<void>;

  // ─── Derived helpers (read-only) ─────────────────────────────────────────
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
    if (!prev) {
      console.warn("patchConfig called before config loaded");
      return;
    }

    // Deep-clone so the mutator can mutate freely without aliasing.
    // structuredClone is the modern, faster alternative to JSON.parse(JSON.stringify(...)).
    const next: Config = structuredClone(prev);
    mutator(next);

    // Optimistic in-memory update first
    set({ config: next });

    // Persist; rollback on failure
    try {
      await writeConfigCmd(next);
    } catch (err) {
      console.error("patchConfig: persist failed, rolling back:", err);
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

  // Derived state — components read these and re-render when config changes.
  theme: () => get().config?.settings.theme ?? "system",
  activeScenario: () => get().config?.settings.default_scenario ?? "All Skills",
  scenarioSkills: () => {
    const cfg = get().config;
    if (!cfg) return null;
    return cfg.scenarios[cfg.settings.default_scenario] ?? null;
  },
}));
