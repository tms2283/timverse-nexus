import { useState, useRef, useEffect } from "react";
import { NavLink } from "react-router-dom";
import {
  BookOpen, LayoutGrid, ShoppingBag, FolderGit2, Settings, ChevronDown, Plus, Check,
} from "lucide-react";
import { useAppStore } from "../store";
import { listScenarios, createScenario, setActiveScenario } from "../lib/invoke";
import { showToast } from "./Toast";

const NAV_ITEMS = [
  { to: "/library",     icon: BookOpen,    label: "Library"     },
  { to: "/matrix",      icon: LayoutGrid,  label: "Matrix"      },
  { to: "/marketplace", icon: ShoppingBag, label: "Marketplace" },
  { to: "/projects",    icon: FolderGit2,  label: "Projects"    },
  { to: "/settings",    icon: Settings,    label: "Settings"    },
];

export default function Sidebar() {
  const config = useAppStore((s) => s.config);
  const patchConfig = useAppStore((s) => s.patchConfig);
  const activeScenario = useAppStore((s) => s.activeScenario());

  const [open, setOpen] = useState(false);
  const [scenarios, setScenarios] = useState<string[]>(["All Skills"]);
  const dropRef = useRef<HTMLDivElement>(null);

  // Load scenario list when dropdown opens
  useEffect(() => {
    if (!open) return;
    listScenarios()
      .then(setScenarios)
      .catch(() => {});
  }, [open]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const selectScenario = async (name: string) => {
    setOpen(false);
    try {
      await setActiveScenario(name);
      await patchConfig((cfg) => { cfg.settings.default_scenario = name; });
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handleNewScenario = async () => {
    const name = prompt("New scenario name:");
    if (!name?.trim()) return;
    try {
      await createScenario(name.trim());
      setScenarios((prev) => [...prev, name.trim()]);
      await selectScenario(name.trim());
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  return (
    <aside className="w-48 flex-shrink-0 flex flex-col border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
      {/* App header + scenario picker */}
      <div className="px-4 py-4 border-b border-gray-200 dark:border-gray-700">
        <h1 className="text-sm font-bold text-gray-900 dark:text-white tracking-tight">AI IDE Hub</h1>

        <div className="relative mt-1.5" ref={dropRef}>
          <button
            onClick={() => setOpen((o) => !o)}
            className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors max-w-full"
          >
            <span className="truncate max-w-[110px]">{activeScenario}</span>
            <ChevronDown size={11} className={`flex-shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>

          {open && (
            <div className="absolute left-0 top-full mt-1 z-50 w-44 bg-white dark:bg-gray-800
                            border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg py-1">
              {scenarios.map((name) => (
                <button
                  key={name}
                  onClick={() => selectScenario(name)}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-left
                             hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  <Check
                    size={12}
                    className={activeScenario === name ? "text-blue-500" : "text-transparent"}
                  />
                  <span className="truncate">{name}</span>
                </button>
              ))}
              <div className="border-t border-gray-100 dark:border-gray-700 mt-1 pt-1">
                <button
                  onClick={handleNewScenario}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-gray-500 dark:text-gray-400
                             hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  <Plus size={12} />
                  New scenario
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              [
                "flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm transition-colors",
                isActive
                  ? "bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-medium"
                  : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50",
              ].join(" ")
            }
          >
            <Icon size={15} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-700">
        <p className="text-xs text-gray-400 dark:text-gray-500">v0.1.0</p>
      </div>
    </aside>
  );
}
