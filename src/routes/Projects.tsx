import { FolderGit2, Plus } from "lucide-react";

export default function Projects() {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <FolderGit2 size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold">Project Workspaces</h2>
        <div className="flex-1" />
        <button className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
                           border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300
                           hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
          <Plus size={14} />
          Add Project
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
        <FolderGit2 size={40} className="text-gray-300 dark:text-gray-600 mb-4" />
        <p className="text-gray-500 dark:text-gray-400 font-medium">No projects registered</p>
        <p className="text-sm text-gray-400 dark:text-gray-500 mt-1 max-w-xs">
          Add a project folder to manage its local skills separate from your global library.
        </p>
        <p className="text-xs text-gray-300 dark:text-gray-600 mt-6 font-mono">Phase 6 — list_projects()</p>
      </div>
    </div>
  );
}
