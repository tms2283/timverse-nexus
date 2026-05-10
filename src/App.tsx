import { useEffect } from "react";

import { tauriErr } from "./lib/tauriErr";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAppStore } from "./store";
import {
  readConfig, detectIdes, scanLibrary,
  checkSkillsManager, importSkillsManager,
  scanIdeSkills, importFromIde,
} from "./lib/invoke";
import Sidebar from "./components/Sidebar";
import { ToastContainer, showToast } from "./components/Toast";
import { KeyboardHandler } from "./components/KeyboardHandler";
import { DialogHost, confirm } from "./components/ui";
import Library from "./routes/Library";
import SkillDetail from "./routes/SkillDetail";
import Matrix from "./routes/Matrix";
import Marketplace from "./routes/Marketplace";
import Projects from "./routes/Projects";
import Settings from "./routes/Settings";
import Help from "./routes/Help";

export default function App() {
  const config = useAppStore((s) => s.config);
  const setConfig = useAppStore((s) => s.setConfig);
  const setDetectedIdes = useAppStore((s) => s.setDetectedIdes);
  const setLibrarySkills = useAppStore((s) => s.setLibrarySkills);
  const setBootstrapError = useAppStore((s) => s.setBootstrapError);
  const patchConfig = useAppStore((s) => s.patchConfig);

  useEffect(() => {
    (async () => {
      try {
        // 1. Load config
        const cfg = await readConfig();
        setConfig(cfg);

        // 2. Detect IDEs + initial library scan (parallel)
        const [ides, skills] = await Promise.all([
          detectIdes(cfg.settings.ide_overrides, cfg.settings.custom_ides ?? []),
          scanLibrary(cfg.settings.library_path),
        ]);
        setDetectedIdes(ides);
        setLibrarySkills(skills);

        // 3. Auto-import: pull ALL skills from every detected IDE into the
        //    Library on every launch. This is what "auto-detect" means.
        //    Idempotent — never overwrites existing Library entries.
        const detectedOnly = ides.filter((ide) => ide.detected);
        if (detectedOnly.length > 0) {
          const results = await Promise.all(
            detectedOnly.map(async (ide) => {
              try {
                const unseen = await scanIdeSkills(ide.install_path, cfg.settings.library_path);
                if (unseen.length === 0) return { ide: ide.name, count: 0 };
                const count = await importFromIde(
                  ide.install_path, cfg.settings.library_path, []
                );
                return { ide: ide.name, count };
              } catch {
                return { ide: ide.name, count: 0 };
              }
            })
          );

          const total = results.reduce((s, r) => s + r.count, 0);
          if (total > 0) {
            const refreshed = await scanLibrary(cfg.settings.library_path);
            setLibrarySkills(refreshed);
            const sources = results
              .filter((r) => r.count > 0)
              .map((r) => r.ide)
              .join(", ");
            showToast(
              `Discovered ${total} skill${total !== 1 ? "s" : ""} from ${sources}`,
              "success"
            );
          }
        }

        // 4. Skills-Manager migration (one-time prompt)
        if (!cfg.migration_skipped) {
          const smPath = await checkSkillsManager();
          if (smPath) {
            const yes = await confirm({
              title: "Existing Skills-Manager found",
              message: `Import your skills from:\n${smPath}\n\nThis copies SKILL.md folders into your Library. Nothing is deleted.`,
              confirmLabel: "Import",
              cancelLabel: "Skip",
            });
            if (yes) {
              const count = await importSkillsManager(smPath);
              showToast(
                `Imported ${count} skill${count !== 1 ? "s" : ""} from Skills-Manager`,
                "success"
              );
              const updated = await scanLibrary(cfg.settings.library_path);
              setLibrarySkills(updated);
            }
            await patchConfig((c) => { c.migration_skipped = true; });
          }
        }
      } catch (err) {
        console.error("bootstrap failed:", err);
        setBootstrapError(tauriErr(err));
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dark mode: single source of truth from config
  const theme = config?.settings.theme ?? "system";
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") { root.classList.add("dark"); return; }
    if (theme === "light") { root.classList.remove("dark"); return; }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    root.classList.toggle("dark", mq.matches);
    const handler = (e: MediaQueryListEvent) => root.classList.toggle("dark", e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [theme]);

  return (
    <BrowserRouter>
      <KeyboardHandler />
      <div className="flex h-screen overflow-hidden bg-app dark:bg-app-dark text-text-body dark:text-text-body-dark">
        <Sidebar />
        <main className="flex-1 overflow-auto">
          <Routes>
            <Route path="/" element={<Navigate to="/library" replace />} />
            <Route path="/library" element={<Library />} />
            <Route path="/library/:skillPath" element={<SkillDetail />} />
            <Route path="/skill/:skillPath" element={<SkillDetail />} />
            <Route path="/matrix" element={<Matrix />} />
            <Route path="/marketplace" element={<Marketplace />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/help" element={<Help />} />
          </Routes>
        </main>
        <ToastContainer />
        <DialogHost />
      </div>
    </BrowserRouter>
  );
}
