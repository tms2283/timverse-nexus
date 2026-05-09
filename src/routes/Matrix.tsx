import { useState, useEffect, useCallback } from "react";
import { LayoutGrid, RefreshCw, Loader2, CheckCircle, Clock, Ban, AlertCircle } from "lucide-react";
import { useAppStore } from "../store";
import { getInstallStatus, planSync, installSkill, enableSkill, disableSkill } from "../lib/invoke";
import type { InstallStatusEntry, ConflictInfo, DetectedIde } from "../types";
import type { SyncTask } from "../lib/invoke";
import ConflictModal from "../components/ConflictModal";
import { showToast } from "../components/Toast";

type CellStatus = "current" | "outdated" | "disabled" | "missing" | "loading";

const CELL_CONFIG: Record<CellStatus, { icon: React.ReactNode; bg: string; label: string }> = {
  current:  { icon: <CheckCircle size={14} />, bg: "text-green-500 bg-green-50 dark:bg-green-900/20", label: "Current" },
  outdated: { icon: <Clock       size={14} />, bg: "text-yellow-500 bg-yellow-50 dark:bg-yellow-900/20", label: "Outdated" },
  disabled: { icon: <Ban         size={14} />, bg: "text-gray-400 bg-gray-50 dark:bg-gray-700/30", label: "Disabled" },
  missing:  { icon: <AlertCircle size={14} />, bg: "text-red-400 bg-red-50 dark:bg-red-900/20", label: "Missing" },
  loading:  { icon: <Loader2     size={14} className="animate-spin" />, bg: "text-gray-300", label: "…" },
};

export default function Matrix() {
  const config = useAppStore((s) => s.config);
  const detectedIdes = useAppStore((s) => s.detectedIdes);
  const librarySkills = useAppStore((s) => s.librarySkills);
  const scenarioSkills = useAppStore((s) => s.scenarioSkills());

  const [statuses, setStatuses] = useState<Record<string, Record<string, CellStatus>>>({});
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [conflict, setConflict] = useState<{ info: ConflictInfo; remaining: SyncTask[] } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number; y: number; skillName: string; skillPath: string; ide: DetectedIde; status: CellStatus;
  } | null>(null);

  const visibleSkills = scenarioSkills
    ? librarySkills.filter((s) => scenarioSkills.includes(s.name))
    : librarySkills;

  const ideTargets: [string, string][] = detectedIdes.map((ide) => [ide.id, ide.install_path]);

  const loadStatuses = useCallback(async () => {
    if (!config || detectedIdes.length === 0 || librarySkills.length === 0) return;
    setLoading(true);
    try {
      const entries = await getInstallStatus(config.settings.library_path, ideTargets);
      const map: Record<string, Record<string, CellStatus>> = {};
      entries.forEach((e: InstallStatusEntry) => {
        if (!map[e.skill_name]) map[e.skill_name] = {};
        map[e.skill_name][e.ide_id] = e.status as CellStatus;
      });
      setStatuses(map);
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setLoading(false);
    }
  }, [config, detectedIdes, librarySkills]);

  useEffect(() => { loadStatuses(); }, [loadStatuses]);

  const setCell = (skillName: string, ideId: string, status: CellStatus) => {
    setStatuses((prev) => ({
      ...prev,
      [skillName]: { ...(prev[skillName] ?? {}), [ideId]: status },
    }));
  };

  const handleCellClick = async (skill: typeof librarySkills[0], ide: DetectedIde) => {
    const status = statuses[skill.name]?.[ide.id] ?? "missing";
    if (status === "current") return;

    setCell(skill.name, ide.id, "loading");
    try {
      const conflictInfo = await installSkill(skill.path, ide.install_path);
      if (conflictInfo) {
        setCell(skill.name, ide.id, status); // restore while user resolves
        setConflict({ info: conflictInfo, remaining: [] });
      } else {
        setCell(skill.name, ide.id, "current");
        showToast(`Installed ${skill.name} → ${ide.name}`, "success");
      }
    } catch (err) {
      setCell(skill.name, ide.id, status);
      showToast(String(err), "error");
    }
  };

  const handleContextAction = async (action: "disable" | "enable") => {
    if (!contextMenu) return;
    const { skillName, ide, status } = contextMenu;
    setContextMenu(null);
    setCell(skillName, ide.id, "loading");
    try {
      if (action === "disable") {
        await disableSkill(skillName, ide.install_path);
        setCell(skillName, ide.id, "disabled");
        showToast(`Disabled ${skillName} in ${ide.name}`, "info");
      } else {
        await enableSkill(skillName, ide.install_path);
        setCell(skillName, ide.id, "outdated"); // will be "current" after sync
        showToast(`Enabled ${skillName} in ${ide.name}`, "success");
      }
    } catch (err) {
      setCell(skillName, ide.id, status);
      showToast(String(err), "error");
    }
  };

  // Sync-all: get task list from Rust, run installs sequentially, pause on conflict
  const handleSyncAll = async () => {
    if (!config) return;
    setSyncing(true);
    try {
      const tasks = await planSync(
        config.settings.library_path,
        scenarioSkills ?? null,
        ideTargets
      );
      await runTasks(tasks);
      showToast("Sync complete", "success");
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setSyncing(false);
    }
  };

  const runTasks = async (tasks: SyncTask[], replace = false, renameTo?: string) => {
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      setCell(task.skill_name, task.ide_id, "loading");
      try {
        // If this is the task we're resolving, pass the resolution options
        const isResolvingTask = i === 0 && (replace || renameTo);
        const conflictInfo = await installSkill(
          task.skill_path,
          task.ide_install_path,
          isResolvingTask ? renameTo : undefined,
          isResolvingTask ? replace : false,
        );
        if (conflictInfo) {
          // Restore the loading cell to its pre-task state
          setCell(task.skill_name, task.ide_id, task.current_status as CellStatus);
          // Pause sync; store remaining tasks for after conflict resolution
          setConflict({ info: conflictInfo, remaining: tasks.slice(i) });
          return; // will resume via resolveConflict
        }
        setCell(task.skill_name, task.ide_id, "current");
      } catch (err) {
        setCell(task.skill_name, task.ide_id, task.current_status as CellStatus);
        showToast(`Failed: ${task.skill_name} → ${task.ide_id}: ${err}`, "error");
      }
    }
  };

  const resolveConflict = async (resolution: "replace" | "keep" | "rename", renameTo?: string) => {
    if (!conflict) return;
    const { remaining } = conflict;
    setConflict(null);
    setSyncing(true);
    try {
      if (resolution === "keep") {
        await runTasks(remaining.slice(1)); // skip the conflicting task
      } else {
        await runTasks(remaining, resolution === "replace", renameTo);
      }
      showToast("Sync complete", "success");
    } finally {
      setSyncing(false);
    }
  };

  const activeScenario = useAppStore((s) => s.activeScenario());

  return (
    <div className="flex flex-col h-full" onClick={() => setContextMenu(null)}>
      {conflict && (
        <ConflictModal
          conflict={conflict.info}
          onReplace={() => resolveConflict("replace")}
          onKeep={() => resolveConflict("keep")}
          onRename={(name) => resolveConflict("rename", name)}
        />
      )}

      {contextMenu && (
        <div
          className="fixed z-40 min-w-[140px] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700
                     rounded-lg shadow-lg py-1 text-sm"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.status === "disabled" ? (
            <button onClick={() => handleContextAction("enable")}
              className="w-full text-left px-3 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-700">
              Enable
            </button>
          ) : (
            <button onClick={() => handleContextAction("disable")}
              className="w-full text-left px-3 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-700">
              Disable
            </button>
          )}
          <button onClick={() => setContextMenu(null)}
            className="w-full text-left px-3 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-500">
            Cancel
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <LayoutGrid size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold">Install Matrix</h2>
        {activeScenario !== "All Skills" && (
          <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
            {activeScenario}
          </span>
        )}
        <div className="flex-1" />
        <button
          onClick={loadStatuses}
          disabled={loading}
          className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 disabled:opacity-40"
          title="Refresh status"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
        </button>
        <button
          onClick={handleSyncAll}
          disabled={syncing || detectedIdes.length === 0 || visibleSkills.length === 0}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
                     bg-green-600 hover:bg-green-700 text-white disabled:opacity-40 transition-colors"
        >
          {syncing ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
          Sync All
        </button>
      </div>

      {/* Matrix */}
      {detectedIdes.length === 0 ? (
        <EmptyState message="No IDEs detected" hint="Add IDE paths in Settings to get started." />
      ) : visibleSkills.length === 0 ? (
        <EmptyState message="No skills in library" hint="Add skills from the Marketplace or create one." />
      ) : (
        <div className="flex-1 overflow-auto">
          <table className="w-full text-sm border-collapse">
            <thead className="sticky top-0 bg-white dark:bg-gray-900 z-10">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400
                               border-b border-gray-200 dark:border-gray-700 min-w-[160px]">
                  Skill
                </th>
                {detectedIdes.map((ide) => (
                  <th key={ide.id}
                    className="px-3 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400
                               border-b border-gray-200 dark:border-gray-700 text-center whitespace-nowrap">
                    {ide.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleSkills.map((skill) => (
                <tr key={skill.name}
                  className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                  <td className="px-4 py-2 font-medium text-gray-900 dark:text-gray-100">
                    {skill.name}
                  </td>
                  {detectedIdes.map((ide) => {
                    const st: CellStatus = statuses[skill.name]?.[ide.id] ?? "missing";
                    const cfg = CELL_CONFIG[st];
                    return (
                      <td key={ide.id} className="px-3 py-2 text-center">
                        <button
                          onClick={() => handleCellClick(skill, ide)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            if (st === "current" || st === "disabled") {
                              setContextMenu({ x: e.clientX, y: e.clientY, skillName: skill.name, skillPath: skill.path, ide, status: st });
                            }
                          }}
                          disabled={st === "loading"}
                          title={`${skill.name} → ${ide.name}: ${cfg.label}`}
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-md transition-colors
                                      disabled:cursor-default ${cfg.bg}
                                      ${st !== "current" && st !== "loading" ? "hover:brightness-90 cursor-pointer" : "cursor-default"}`}
                        >
                          {cfg.icon}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Legend */}
      <div className="flex items-center gap-4 px-6 py-2 border-t border-gray-100 dark:border-gray-800 text-xs text-gray-400 dark:text-gray-500">
        {(["current", "outdated", "disabled", "missing"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1">
            <span className={CELL_CONFIG[s].bg}>{CELL_CONFIG[s].icon}</span>
            {CELL_CONFIG[s].label}
          </span>
        ))}
        <span className="ml-auto text-gray-300 dark:text-gray-600">right-click a cell to disable/enable</span>
      </div>
    </div>
  );
}

function EmptyState({ message, hint }: { message: string; hint: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
      <LayoutGrid size={40} className="text-gray-300 dark:text-gray-600 mb-4" />
      <p className="text-gray-500 dark:text-gray-400 font-medium">{message}</p>
      <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">{hint}</p>
    </div>
  );
}
