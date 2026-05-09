import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAppStore } from "./store";
import { readConfig, detectIdes } from "./lib/invoke";
import Sidebar from "./components/Sidebar";
import Library from "./routes/Library";
import SkillDetail from "./routes/SkillDetail";
import Matrix from "./routes/Matrix";
import Marketplace from "./routes/Marketplace";
import Projects from "./routes/Projects";
import Settings from "./routes/Settings";

export default function App() {
  const { theme, setConfig, setDetectedIdes } = useAppStore();

  // Bootstrap: load config + detect IDEs once on mount
  useEffect(() => {
    readConfig()
      .then((cfg) => {
        setConfig(cfg);
        return detectIdes(cfg.settings.ide_overrides);
      })
      .then(setDetectedIdes)
      .catch(console.error);
  }, []);

  // Dark mode: react to theme changes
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
      </div>
    </BrowserRouter>
  );
}
