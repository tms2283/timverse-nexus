import { useState, useRef, useEffect } from "react";

import { tauriErr } from "../lib/tauriErr";
import { NavLink } from "react-router-dom";
import {
  BookOpen, LayoutGrid, ShoppingBag, FolderGit2, Settings,
  ChevronDown, Plus, Check, Pencil, Trash2, X, HelpCircle,
} from "lucide-react";
import { useAppStore } from "../store";
import {
  listScenarios, createScenario, renameScenario,
  deleteScenario, setActiveScenario,
} from "../lib/invoke";
import { prompt as askPrompt, confirm as askConfirm } from "./ui";
import { showToast } from "./Toast";

const NAV_ITEMS = [
  { to: "/library",     icon: BookOpen,    label: "Library"     },
  { to: "/matrix",      icon: LayoutGrid,  label: "Matrix"      },
  { to: "/marketplace", icon: ShoppingBag, label: "Marketplace" },
  { to: "/projects",    icon: FolderGit2,  label: "Projects"    },
  { to: "/settings",    icon: Settings,    label: "Settings"    },
  { to: "/help",        icon: HelpCircle,  label: "Help"        },
];

export default function Sidebar() {
  const config = useAppStore((s) => s.config);
  const patchConfig = useAppStore((s) => s.patchConfig);
  const activeScenario = useAppStore((s) => s.activeScenario());

  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const [scenarios, setScenarios] = useState<string[]>(["All Skills"]);
  const dropRef = useRef<HTMLDivElement>(null);

  const loadScenarios = () =>
    listScenarios().then(setScenarios).catch(() => {});

  useEffect(() => {
    if (open || managing) loadScenarios();
  }, [open, managing]);

  // Close picker on outside click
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
      showToast(tauriErr(err), "error");
    }
  };

  const handleNewScenario = async () => {
    const name = await askPrompt({
      title: "New scenario",
      label: "Name",
      placeholder: "e.g. Work, Focus, Research",
      validator: (v) => (!v.trim() ? "Required" : null),
    });
    if (!name) return;
    try {
      await createScenario(name);
      await loadScenarios();
      await selectScenario(name);
    } catch (err) {
      showToast(tauriErr(err), "error");
    }
  };

  const handleRename = async (oldName: string) => {
    const newName = await askPrompt({
      title: "Rename scenario",
      label: "New name",
      defaultValue: oldName,
      validator: (v) => (!v.trim() || v.trim() === oldName ? (v.trim() ? "Same name" : "Required") : null),
    });
    if (!newName) return;
    try {
      await renameScenario(oldName, newName);
      await loadScenarios();
      if (activeScenario === oldName) {
        await patchConfig((cfg) => { cfg.settings.default_scenario = newName; });
      }
      showToast("Renamed", "success");
    } catch (err) {
      showToast(tauriErr(err), "error");
    }
  };

  const handleDelete = async (name: string) => {
    const ok = await askConfirm({
      title: `Delete "${name}"?`,
      message: "Skills in this scenario are not affected — only the grouping is removed.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteScenario(name);
      await loadScenarios();
      if (activeScenario === name) {
        await patchConfig((cfg) => { cfg.settings.default_scenario = "All Skills"; });
      }
      showToast("Scenario deleted", "info");
    } catch (err) {
      showToast(tauriErr(err), "error");
    }
  };

  return (
    <>
      {/* Scenario manager modal */}
      {managing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-surface dark:bg-surface-dark rounded-lg shadow-xl border border-border-subtle dark:border-border-subtle-dark p-5 w-80 mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-h2 text-text-strong dark:text-text-strong-dark">Scenarios</h3>
              <button onClick={() => setManaging(false)} className="text-text-faint dark:text-text-faint-dark hover:text-text-body dark:hover:text-text-body-dark cursor-pointer">
                <X size={15} />
              </button>
            </div>
            <div className="space-y-1 max-h-60 overflow-y-auto">
              {scenarios.map((name) => (
                <div key={name} className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover dark:hover:bg-hover-dark">
                  <span className="flex-1 text-body text-text-body dark:text-text-body-dark truncate">{name}</span>
                  {name !== "All Skills" && (
                    <>
                      <button onClick={() => handleRename(name)} title="Rename"
                        className="text-text-faint dark:text-text-faint-dark hover:text-accent cursor-pointer p-0.5">
                        <Pencil size={12} />
                      </button>
                      <button onClick={() => handleDelete(name)} title="Delete"
                        className="text-text-faint dark:text-text-faint-dark hover:text-status-error cursor-pointer p-0.5">
                        <Trash2 size={12} />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
            <button
              onClick={handleNewScenario}
              className="mt-3 flex items-center gap-1.5 text-small text-accent hover:underline cursor-pointer"
            >
              <Plus size={12} /> New scenario
            </button>
          </div>
        </div>
      )}

      <aside className="w-48 flex-shrink-0 flex flex-col border-r border-border-subtle dark:border-border-subtle-dark bg-surface-2 dark:bg-surface-2-dark">
        {/* App header + scenario picker */}
        <div className="px-4 py-3 border-b border-border-subtle dark:border-border-subtle-dark">
          <h1 className="text-small font-bold text-text-strong dark:text-text-strong-dark tracking-tight">AI IDE Hub</h1>

          <div className="relative mt-1.5 flex items-center gap-1" ref={dropRef}>
            <button
              onClick={() => setOpen((o) => !o)}
              className="flex items-center gap-1 text-tiny text-text-muted dark:text-text-muted-dark hover:text-text-body dark:hover:text-text-body-dark transition-colors duration-150 cursor-pointer flex-1 min-w-0"
            >
              <span className="truncate max-w-[90px]">{activeScenario}</span>
              <ChevronDown size={10} className={`flex-shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
            </button>
            <button
              onClick={() => { setOpen(false); setManaging(true); }}
              title="Manage scenarios"
              className="text-text-faint dark:text-text-faint-dark hover:text-text-muted dark:hover:text-text-muted-dark cursor-pointer flex-shrink-0"
            >
              <Pencil size={10} />
            </button>

            {open && (
              <div className="absolute left-0 top-full mt-1 z-50 w-44 bg-surface dark:bg-surface-dark border border-border-default dark:border-border-default-dark rounded-lg shadow-lg py-1">
                {scenarios.map((name) => (
                  <button
                    key={name}
                    onClick={() => selectScenario(name)}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-body text-left hover:bg-hover dark:hover:bg-hover-dark transition-colors duration-150 cursor-pointer"
                  >
                    <Check size={11} className={activeScenario === name ? "text-accent" : "text-transparent"} />
                    <span className="truncate text-text-body dark:text-text-body-dark">{name}</span>
                  </button>
                ))}
                <div className="border-t border-border-subtle dark:border-border-subtle-dark mt-1 pt-1">
                  <button
                    onClick={handleNewScenario}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-body text-text-muted dark:text-text-muted-dark hover:bg-hover dark:hover:bg-hover-dark transition-colors duration-150 cursor-pointer"
                  >
                    <Plus size={11} /> New scenario
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-2 py-2 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                [
                  "flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-body transition-colors duration-150 cursor-pointer",
                  isActive
                    ? "bg-active dark:bg-active-dark text-accent font-medium"
                    : "text-text-body dark:text-text-body-dark hover:bg-hover dark:hover:bg-hover-dark",
                ].join(" ")
              }
            >
              <Icon size={14} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="px-4 py-2 border-t border-border-subtle dark:border-border-subtle-dark">
          <p className="text-tiny text-text-faint dark:text-text-faint-dark">v0.1.0</p>
        </div>
      </aside>
    </>
  );
}
