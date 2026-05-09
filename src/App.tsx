import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAppStore } from "./store";
import { readConfig, detectIdes } from "./lib/invoke";
import Sidebar from "./components/Sidebar";
import { ToastContainer } from "./components/Toast";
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
  const setBootstrapError = useAppStore((s) => s.setBootstrapError);
  const refreshLibrary = useAppStore((s) => s.refreshLibrary);

  // Bootstrap: load config + detect IDEs once on mount
  useEffect(() => {
    (async () => {
      try {
        const cfg = await readConfig();
        setConfig(cfg);
        const ides = await detectIdes(
          cfg.settings.ide_overrides,
          cfg.settings.custom_ides ?? []
        );
        setDetectedIdes(ides);
        // Kick off library scan in background — doesn't block the UI
        const skills = await import("./lib/invoke").then((m) =>
          m.scanLibrary(cfg.settings.library_path)
        );
        useAppStore.getState().setLibrarySkills(skills);
      } catch (err) {
        console.error("bootstrap failed:", err);
        setBootstrapError(String(err));
      }
    })();
  }, [setConfig, setDetectedIdes, setBootstrapError]);

  // Dark mode: derived directly from config.settings.theme — single source of truth.
  const theme = config?.settings.theme ?? "system";
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
      return;
    }
    if (theme === "light") {
      root.classList.remove("dark");
      return;
    }
    // system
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
