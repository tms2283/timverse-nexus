import { LayoutGrid, RefreshCw } from "lucide-react";
import { useAppStore } from "../store";

export default function Matrix() {
  const { detectedIdes, librarySkills, activeScenario } = useAppStore();

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <LayoutGrid size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold">Install Matrix</h2>
        <span className="text-sm text-gray-400 dark:text-gray-500">— {activeScenario}</span>
        <div className="flex-1" />
        <button className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
                           bg-green-600 hover:bg-green-700 text-white transition-colors">
          <RefreshCw size={13} />
          Sync All
        </button>
      </div>

      {detectedIdes.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
          <LayoutGrid size={40} className="text-gray-300 dark:text-gray-600 mb-4" />
          <p className="text-gray-500 dark:text-gray-400 font-medium">No IDEs detected</p>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">
            Add IDE paths in Settings to get started.
          </p>
          <p className="text-xs text-gray-300 dark:text-gray-600 mt-6 font-mono">Phase 4 — get_install_status()</p>
        </div>
      ) : (
        <div className="overflow-auto flex-1 p-6">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr>
                <th className="text-left px-3 py-2 text-gray-500 dark:text-gray-400 font-medium border-b border-gray-200 dark:border-gray-700">
                  Skill
                </th>
                {detectedIdes.map((ide) => (
                  <th key={ide.id} className="px-3 py-2 text-gray-500 dark:text-gray-400 font-medium border-b border-gray-200 dark:border-gray-700 text-center">
                    {ide.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {librarySkills.length === 0 ? (
                <tr>
                  <td colSpan={detectedIdes.length + 1} className="px-3 py-8 text-center text-gray-400 dark:text-gray-500">
                    No skills in library yet
                  </td>
                </tr>
              ) : (
                librarySkills.map((skill) => (
                  <tr key={skill.name} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-3 py-2 font-medium">{skill.name}</td>
                    {detectedIdes.map((ide) => (
                      <td key={ide.id} className="px-3 py-2 text-center text-gray-400">—</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
