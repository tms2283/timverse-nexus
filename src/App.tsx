import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAppStore } from "./store";
import { readConfig, detectIdes, scanLibrary, checkSkillsManager, importSkillsManager } from "./lib/invoke";
import Sidebar from "./components/Sidebar";
import { ToastContainer, showToast } from "./components/Toast";
import Library from "./routes/Library";
import SkillDetail from "./routes/SkillDetail";
import Matrix from "./routes/Matrix";
import Marketplace from "./routes/Marketplace";
import Projects from "./routes/Projects";
import Settings from "./routes/Settings";

export default function App() {
  const config = useAppStore((s) => s.config);
  const setConfig = useAppStore((s) => s.setConfig);
  const setDetectedIdes = useAppStore((s) => s.setDetectedIdes);
  const setLibrarySkills = useAppStore((s) => s.setLibrarySkills);
  const setBootstrapError = useAppStore((s) => s.setBootstrapError);
  const patchConfig = useAppStore((s) => s.patchConfig);

  // Bootstrap: load config + detect IDEs + scan library
  useEffect(() => {
    (async () => {
      try {
        const cfg = await readConfig();
        setConfig(cfg);

        // IDE detection and library scan in parallel
        const [ides, skills] = await Promise.all([
          detectIdes(cfg.settings.ide_overrides, cfg.settings.custom_ides ?? []),
          scanLibrary(cfg.settings.library_path),
        ]);
        setDetectedIdes(ides);
        setLibrarySkills(skills);

        // Skills-Manager migration: show once on first launch if SM is found
        if (!cfg.migration_skipped) {
          const smPath = await checkSkillsManager();
          if (smPath) {
            const yes = confirm(
              `Found an existing Skills-Manager installation at:\n${smPath}\n\nImport your skills into the library?`
            );
            if (yes) {
              const count = await importSkillsManager(smPath);
              showToast(`Imported ${count} skill${count !== 1 ? "s" : ""} from Skills-Manager`, "success");
              // Re-scan library to pick up imported skills
              const updated = await scanLibrary(cfg.settings.library_path);
              setLibrarySkills(updated);
            }
            // Either way, mark migration as done
            await patchConfig((c) => { c.migration_skipped = true; });
          }
        }
      } catch (err) {
        console.error("bootstrap failed:", err);
        setBootstrapError(String(err));
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dark mode: derived from config — single source of truth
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
      <div className="flex h-screen overflow-hidden bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
        <Sidebar />
        <main className="flex-1 overflow-auto">
          <Routes>
            <Route path="/" element={<Navigate to="/library" replace />} />
            <Route path="/library" element={<Library />} />
            <Route path="/skill/:skillPath" element={<SkillDetail />} />
            <Route path="/matrix" element={<Matrix />} />
            <Route path="/marketplace" element={<Marketplace />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
        <ToastContainer />
      </div>
    </BrowserRouter>
  );
}
