import { ShoppingBag } from "lucide-react";
import { useAppStore } from "../store";

export default function Marketplace() {
  const { config } = useAppStore();
  const sources = config?.marketplace_sources ?? [];

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <ShoppingBag size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold">Marketplace</h2>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Source list */}
        <div className="w-48 flex-shrink-0 border-r border-gray-200 dark:border-gray-700 overflow-y-auto">
          <div className="px-3 py-3">
            <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">
              Sources
            </p>
            {sources.filter((s) => s.enabled).map((source) => (
              <button
                key={source.id}
                className="w-full text-left px-2 py-1.5 text-sm rounded-md text-gray-600 dark:text-gray-300
                           hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors"
              >
                {source.name}
              </button>
            ))}
          </div>
        </div>

        {/* Skill list + preview */}
        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
          <ShoppingBag size={40} className="text-gray-300 dark:text-gray-600 mb-4" />
          <p className="text-gray-500 dark:text-gray-400 font-medium">Select a source to browse skills</p>
          <p className="text-xs text-gray-300 dark:text-gray-600 mt-6 font-mono">Phase 5 — fetch_marketplace()</p>
        </div>
      </div>
    </div>
  );
}
