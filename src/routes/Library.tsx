import { BookOpen, Search, Plus } from "lucide-react";

export default function Library() {
  return (
    <div className="flex flex-col h-full">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <BookOpen size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold">Library</h2>
        <div className="flex-1" />
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search or paste GitHub URL…"
            className="pl-8 pr-3 py-1.5 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                       bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100
                       placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500 w-64"
          />
        </div>
        <button className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
                           bg-blue-600 hover:bg-blue-700 text-white transition-colors">
          <Plus size={14} />
          New Skill
        </button>
      </div>

      {/* Empty state — Phase 2 wires this up */}
      <div className="flex-1 flex flex-col items-center justify-center text-center p-12">
        <BookOpen size={40} className="text-gray-300 dark:text-gray-600 mb-4" />
        <p className="text-gray-500 dark:text-gray-400 font-medium">Your library is empty</p>
        <p className="text-sm text-gray-400 dark:text-gray-500 mt-1 max-w-xs">
          Add skills from the Marketplace, paste a GitHub URL above, or create one from scratch.
        </p>
        <p className="text-xs text-gray-300 dark:text-gray-600 mt-6 font-mono">Phase 2 — scan_library()</p>
      </div>
    </div>
  );
}
