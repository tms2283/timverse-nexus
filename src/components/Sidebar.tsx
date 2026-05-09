import { NavLink } from "react-router-dom";
import {
  BookOpen,
  LayoutGrid,
  ShoppingBag,
  FolderGit2,
  Settings,
  ChevronDown,
} from "lucide-react";
import { useAppStore } from "../store";

const NAV_ITEMS = [
  { to: "/library",     icon: BookOpen,    label: "Library"     },
  { to: "/matrix",      icon: LayoutGrid,  label: "Matrix"      },
  { to: "/marketplace", icon: ShoppingBag, label: "Marketplace" },
  { to: "/projects",    icon: FolderGit2,  label: "Projects"    },
  { to: "/settings",    icon: Settings,    label: "Settings"    },
];

export default function Sidebar() {
  const config = useAppStore((s) => s.config);
  const activeScenario = config?.settings.default_scenario ?? "All Skills";

  return (
    <aside className="w-48 flex-shrink-0 flex flex-col border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
      {/* App header */}
      <div className="px-4 py-4 border-b border-gray-200 dark:border-gray-700">
        <h1 className="text-sm font-bold text-gray-900 dark:text-white tracking-tight">
          AI IDE Hub
        </h1>
        {/* Scenario picker (Phase 3 will wire CRUD; for now read-only) */}
        <button
          className="flex items-center gap-1 mt-1.5 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
          title="Switch scenario (Phase 3)"
        >
          <span className="truncate max-w-[110px]">{activeScenario}</span>
          <ChevronDown size={11} />
        </button>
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

      {/* Footer */}
      <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-700">
        <p className="text-xs text-gray-400 dark:text-gray-500">v0.1.0</p>
      </div>
    </aside>
  );
}
