import { useState, useEffect, useCallback } from "react";

import { tauriErr } from "../lib/tauriErr";
import { useNavigate } from "react-router-dom";
import { LayoutGrid, RefreshCw, CheckCircle, Clock, Ban, AlertCircle, Loader2, Download, HelpCircle } from "lucide-react";
import { useAppStore } from "../store";
import { getInstallStatus, planSync, installSkill, enableSkill, disableSkill, scanIdeSkills, importFromIde } from "../lib/invoke";
import type { InstallStatusEntry, ConflictInfo, DetectedIde } from "../types";
import type { SyncTask } from "../lib/invoke";
import ConflictModal from "../components/ConflictModal";
import { Button, SkeletonRow, EmptyState, Badge } from "../components/ui";
import { showToast } from "../components/Toast";

type CellStatus = "current" | "outdated" | "disabled" | "missing" | "loading";

const CELL: Record<CellStatus, { icon: React.ReactNode; label: string; cls: string }> = {
  current:  { icon: <CheckCircle size={13} />, label: "Current",  cls: "text-status-ok bg-green-50 dark:bg-green-900/20" },
  outdated: { icon: <Clock       size={13} />, label: "Outdated", cls: "text-status-warn bg-amber-50 dark:bg-amber-900/20" },
  disabled: { icon: <Ban         size={13} />, label: "Disabled", cls: "text-status-disabled bg-hover dark:bg-hover-dark" },
  missing:  { icon: <AlertCircle size={13} />, label: "Missing",  cls: "text-status-error bg-red-50 dark:bg-red-900/20" },
  loading:  { icon: <Loader2     size={13} className="animate-spin" />, label: "…", cls: "text-text-faint dark:text-text-faint-dark" },
};

export default function Matrix() {
  const navigate = useNavigate();
  const config = useAppStore((s) => s.config);
  const detectedIdes = useAppStore((s) => s.detectedIdes);
  const librarySkills = useAppStore((s) => s.librarySkills);
  const refreshLibrary = useAppStore((s) => s.refreshLibrary);
  const scenarioSkills = useAppStore((s) => s.scenarioSkills());
  const activeScenario = useAppStore((s) => s.activeScenario());

  const [statuses, setStatuses] = useState<Record<string, Record<string, CellStatus>>>({});
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [conflict, setConflict] = useState<{ info: ConflictInfo; remaining: SyncTask[] } | null>(null);
  const [ctx, setCtx] = useState<{ x: number; y: number; skillName: string; skillPath: string; ide: DetectedIde; status: CellStatus } | null>(null);
  const [importModal, setImportModal] = useState<{ ide: DetectedIde; skills: string[] } | null>(null);
  const [importing, setImporting] = useState(false);

  const visible = scenarioSkills ? librarySkills.filter((s) => scenarioSkills.includes(s.name)) : librarySkills;
  const ideTargets: [string, string][] = detectedIdes.map((i) => [i.id, i.install_path]);

  const loadStatuses = useCallback(async () => {
    if (!config || !detectedIdes.length || !librarySkills.length) return;
    setLoading(true);
    try {
      const entries = await getInstallStatus(config.settings.library_path, ideTargets);
      const map: Record<string, Record<string, CellStatus>> = {};
      entries.forEach((e: InstallStatusEntry) => {
        if (!map[e.skill_name]) map[e.skill_name] = {};
        map[e.skill_name][e.ide_id] = e.status as CellStatus;
      });
      setStatuses(map);
    } catch (err) { showToast(tauriErr(err), "error"); }
    finally { setLoading(false); }
  }, [config, detectedIdes, librarySkills]);

  useEffect(() => { loadStatuses(); }, [loadStatuses]);

  const setCell = (skill: string, ide: string, st: CellStatus) =>
    setStatuses((prev) => ({ ...prev, [skill]: { ...(prev[skill] ?? {}), [ide]: st } }));

  const handleCell = async (skill: (typeof librarySkills)[0], ide: DetectedIde) => {
    const st = statuses[skill.name]?.[ide.id] ?? "missing";
    if (st === "current" || st === "loading") return;
    setCell(skill.name, ide.id, "loading");
    try {
      const info = await installSkill(skill.path, ide.install_path);
      if (info) {
        setCell(skill.name, ide.id, st);
        setConflict({ info, remaining: [] });
      } else {
        setCell(skill.name, ide.id, "current");
        showToast(`Installed ${skill.name} → ${ide.name}`, "success");
      }
    } catch (err) {
      setCell(skill.name, ide.id, st);
      showToast(tauriErr(err), "error");
    }
  };

  const handleCtxAction = async (action: "enable" | "disable") => {
    if (!ctx) return;
    const { skillName, ide, status } = ctx;
    setCtx(null);
    setCell(skillName, ide.id, "loading");
    try {
      if (action === "disable") {
        await disableSkill(skillName, ide.install_path);
        setCell(skillName, ide.id, "disabled");
        showToast(`Disabled ${skillName} in ${ide.name}`, "info");
      } else {
        await enableSkill(skillName, ide.install_path);
        setCell(skillName, ide.id, "outdated");
        showToast(`Enabled ${skillName} in ${ide.name}`, "success");
      }
    } catch (err) {
      setCell(skillName, ide.id, status);
      showToast(tauriErr(err), "error");
    }
  };

  const handleSyncAll = async () => {
    if (!config) return;
    setSyncing(true);
    try {
      const tasks = await planSync(config.settings.library_path, scenarioSkills ?? null, ideTargets);
      await runTasks(tasks);
      showToast("Sync complete", "success");
    } catch (err) { showToast(tauriErr(err), "error"); }
    finally { setSyncing(false); }
  };

  const openImportModal = async (ide: DetectedIde) => {
    if (!config) return;
    try {
      const skills = await scanIdeSkills(ide.install_path, config.settings.library_path);
      setImportModal({ ide, skills });
    } catch (err) { showToast(tauriErr(err), "error"); }
  };

  const handleImportFromIde = async () => {
    if (!importModal || !config) return;
    setImporting(true);
    try {
      const count = await importFromIde(importModal.ide.install_path, config.settings.library_path, []);
      await refreshLibrary();
      await loadStatuses();
      setImportModal(null);
      showToast(`Imported ${count} skill${count !== 1 ? "s" : ""} from ${importModal.ide.name}`, "success");
    } catch (err) { showToast(tauriErr(err), "error"); }
    finally { setImporting(false); }
  };

  const runTasks = async (tasks: SyncTask[], replace = false, renameTo?: string) => {
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      setCell(task.skill_name, task.ide_id, "loading");
      try {
        const resolving = i === 0 && (replace || renameTo);
        const info = await installSkill(task.skill_path, task.ide_install_path,
          resolving ? renameTo : undefined, resolving ? replace : false);
        if (info) {
          setCell(task.skill_name, task.ide_id, task.current_status as CellStatus);
          setConflict({ info, remaining: tasks.slice(i) });
          return;
        }
        setCell(task.skill_name, task.ide_id, "current");
      } catch (err) {
        setCell(task.skill_name, task.ide_id, task.current_status as CellStatus);
        showToast(`${task.skill_name}: ${err}`, "error");
      }
    }
  };

  const resolveConflict = async (res: "replace" | "keep" | "rename", renameTo?: string) => {
    if (!conflict) return;
    const { remaining } = conflict;
    setConflict(null);
    setSyncing(true);
    try {
      if (res === "keep") await runTasks(remaining.slice(1));
      else await runTasks(remaining, res === "replace", renameTo);
      showToast("Sync complete", "success");
    } finally { setSyncing(false); }
  };

  return (
    <div className="flex flex-col h-full" onClick={() => setCtx(null)}>
      {conflict && (
        <ConflictModal
          conflict={conflict.info}
          onReplace={() => resolveConflict("replace")}
          onKeep={() => resolveConflict("keep")}
          onRename={(n) => resolveConflict("rename", n)}
        />
      )}

      {/* Import from IDE modal */}
      {importModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-surface dark:bg-surface-dark rounded-lg shadow-xl border border-border-subtle dark:border-border-subtle-dark p-5 w-full max-w-sm mx-4">
            <h3 className="text-h2 text-text-strong dark:text-text-strong-dark mb-1">
              Import from {importModal.ide.name}
            </h3>
            <p className="text-small text-text-muted dark:text-text-muted-dark mb-4">
              These skills are in <code className="font-mono">{importModal.ide.install_path}</code> but not yet in your Library.
            </p>
            {importModal.skills.length === 0 ? (
              <p className="text-body text-text-muted dark:text-text-muted-dark mb-4">
                ✓ All skills in this IDE are already in your Library.
              </p>
            ) : (
              <div className="max-h-48 overflow-y-auto rounded-md border border-border-subtle dark:border-border-subtle-dark mb-4">
                {importModal.skills.map((name) => (
                  <div key={name} className="px-3 py-1.5 text-small text-text-body dark:text-text-body-dark font-mono border-b border-border-subtle dark:border-border-subtle-dark last:border-0">
                    {name}
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2 justify-end">
              <Button variant="secondary" size="sm" onClick={() => setImportModal(null)}>Cancel</Button>
              {importModal.skills.length > 0 && (
                <Button variant="primary" size="sm" loading={importing} onClick={handleImportFromIde}>
                  Import {importModal.skills.length} skill{importModal.skills.length !== 1 ? "s" : ""}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {ctx && (
        <div className="fixed z-40 bg-surface dark:bg-surface-dark border border-border-default dark:border-border-default-dark rounded-lg shadow-lg py-1 min-w-[140px]"
          style={{ top: ctx.y, left: ctx.x }} onClick={(e) => e.stopPropagation()}>
          {ctx.status === "disabled"
            ? <button onClick={() => handleCtxAction("enable")} className="w-full text-left px-3 py-1.5 text-small hover:bg-hover dark:hover:bg-hover-dark cursor-pointer">Enable</button>
            : <button onClick={() => handleCtxAction("disable")} className="w-full text-left px-3 py-1.5 text-small hover:bg-hover dark:hover:bg-hover-dark cursor-pointer">Disable</button>}
          <button onClick={() => setCtx(null)} className="w-full text-left px-3 py-1.5 text-small text-text-muted dark:text-text-muted-dark hover:bg-hover dark:hover:bg-hover-dark cursor-pointer">Cancel</button>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-3 border-b border-border-subtle dark:border-border-subtle-dark">
        <LayoutGrid size={18} className="text-text-faint dark:text-text-faint-dark" />
        <h2 className="text-h2 text-text-strong dark:text-text-strong-dark">Install Matrix</h2>
        {activeScenario !== "All Skills" && <Badge variant="info">{activeScenario}</Badge>}
        <div className="flex-1" />
        <button onClick={loadStatuses} disabled={loading} className="p-1.5 text-text-faint dark:text-text-faint-dark hover:text-text-body dark:hover:text-text-body-dark cursor-pointer disabled:opacity-40" title="Refresh">
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
        </button>
        <Button variant="primary" size="sm" loading={syncing} leftIcon={<RefreshCw size={13} />}
          onClick={handleSyncAll} disabled={!detectedIdes.length || !visible.length}>
          Sync All
        </Button>
      </div>

      {!detectedIdes.length ? (
        <EmptyState icon={LayoutGrid} title="No IDEs detected" description="Add IDE paths in Settings to get started." />
      ) : !visible.length ? (
        <EmptyState icon={LayoutGrid} title="No skills in library" description="Add skills from the Marketplace or create one." />
      ) : (
        <div className="flex-1 overflow-auto">
          {/* Explainer banner */}
          <div className="px-6 py-2.5 bg-blue-50 dark:bg-blue-900/20 border-b border-border-subtle dark:border-border-subtle-dark flex items-center gap-2 text-small text-text-muted dark:text-text-muted-dark">
            <AlertCircle size={13} className="text-accent flex-shrink-0" />
            <span>
              <strong className="text-text-body dark:text-text-body-dark">Missing</strong> means the skill is in your Library but not yet installed to that IDE. Click a cell or <strong>Sync All</strong> to install.
              {" "}Skills already in an IDE but not in your Library? Click the <Download size={11} className="inline" /> icon in the column header to import them.
              {" "}<button onClick={() => navigate("/help")} className="text-accent hover:underline cursor-pointer">Learn more</button>
            </span>
          </div>

          <table className="w-full text-small border-collapse">
            <thead className="sticky top-0 bg-app dark:bg-app-dark z-10">
              <tr>
                <th className="text-left px-4 py-2.5 text-text-faint dark:text-text-faint-dark font-semibold border-b border-border-subtle dark:border-border-subtle-dark min-w-[160px]">Skill</th>
                {detectedIdes.map((ide) => (
                  <th key={ide.id} className="px-3 py-2.5 text-text-faint dark:text-text-faint-dark font-semibold border-b border-border-subtle dark:border-border-subtle-dark text-center whitespace-nowrap">
                    <div className="flex items-center justify-center gap-1">
                      <span>{ide.name}</span>
                      <button
                        onClick={() => openImportModal(ide)}
                        title={`Import skills from ${ide.name} into Library`}
                        className="text-text-faint dark:text-text-faint-dark hover:text-accent cursor-pointer opacity-60 hover:opacity-100 transition-opacity"
                      >
                        <Download size={11} />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} columns={detectedIdes.length} />)
                : visible.map((skill) => (
                  <tr key={skill.name} className="border-b border-border-subtle dark:border-border-subtle-dark hover:bg-hover/50 dark:hover:bg-hover-dark/30">
                    <td className="px-4 py-2 font-medium text-text-body dark:text-text-body-dark">{skill.name}</td>
                    {detectedIdes.map((ide) => {
                      const st: CellStatus = statuses[skill.name]?.[ide.id] ?? "missing";
                      const c = CELL[st];
                      return (
                        <td key={ide.id} className="px-3 py-2 text-center">
                          <button
                            title={`${skill.name} → ${ide.name}: ${c.label}`}
                            disabled={st === "loading"}
                            onClick={() => handleCell(skill, ide)}
                            onContextMenu={(e) => {
                              if (st === "current" || st === "disabled") {
                                e.preventDefault();
                                setCtx({ x: e.clientX, y: e.clientY, skillName: skill.name, skillPath: skill.path, ide, status: st });
                              }
                            }}
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-md transition-colors duration-150 cursor-pointer disabled:cursor-default ${c.cls} ${st !== "current" && st !== "loading" ? "hover:brightness-95" : ""}`}
                          >
                            {c.icon}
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
      <div className="flex items-center gap-4 px-6 py-2 border-t border-border-subtle dark:border-border-subtle-dark text-tiny text-text-faint dark:text-text-faint-dark">
        {(["current", "outdated", "disabled", "missing"] as const).map((s) => (
          <span key={s} className={`flex items-center gap-1 ${CELL[s].cls}`}>
            {CELL[s].icon} {CELL[s].label}
          </span>
        ))}
        <span className="ml-auto">right-click a cell to disable/enable</span>
      </div>
    </div>
  );
}
