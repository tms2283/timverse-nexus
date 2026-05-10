import { useState, useEffect } from "react";
import { FolderGit2, Plus, Upload, Download, Trash2, Loader2, Folder } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { listProjects, addProject, removeProject, pullToProject, pushToLibrary, scanLibrary } from "../lib/invoke";
import { tauriErr } from "../lib/tauriErr";
import type { ProjectDetail } from "../lib/invoke";
import { useAppStore } from "../store";
import { Button, EmptyState } from "../components/ui";
import { tauriErr } from "../lib/tauriErr";
import { confirm as askConfirm } from "../components/ui";
import { tauriErr } from "../lib/tauriErr";
import { showToast } from "../components/Toast";

export default function Projects() {
  const refreshLibrary = useAppStore((s) => s.refreshLibrary);
  const librarySkills = useAppStore((s) => s.librarySkills);

  const [projects, setProjects] = useState<ProjectDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ProjectDetail | null>(null);
  const [projectSkills, setProjectSkills] = useState<string[]>([]);
  const [loadingSkills, setLoadingSkills] = useState(false);

  const load = async () => {
    try {
      const list = await listProjects();
      setProjects(list);
      if (selected) {
        const updated = list.find((p) => p.path === selected.path);
        if (updated) setSelected(updated);
      }
    } catch (err) {
      showToast(tauriErr(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!selected?.skills_dir) { setProjectSkills([]); return; }
    setLoadingSkills(true);
    scanLibrary(selected.skills_dir)
      .then((skills) => setProjectSkills(skills.map((s) => s.path)))
      .catch(() => setProjectSkills([]))
      .finally(() => setLoadingSkills(false));
  }, [selected?.skills_dir]);

  const handleAdd = async () => {
    const dir = await openDialog({ directory: true, multiple: false });
    if (typeof dir !== "string") return;
    try {
      await addProject(dir);
      await load();
      showToast("Project registered", "success");
    } catch (err) { showToast(tauriErr(err), "error"); }
  };

  const handleRemove = async (project: ProjectDetail) => {
    const ok = await askConfirm({
      title: `Remove "${project.name}"?`,
      message: "This removes the project from the list. No files are deleted.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    try {
      await removeProject(project.path);
      if (selected?.path === project.path) setSelected(null);
      await load();
      showToast("Project removed", "info");
    } catch (err) { showToast(tauriErr(err), "error"); }
  };

  const handlePull = async (skillPath: string) => {
    if (!selected) return;
    try {
      const dest = await pullToProject(skillPath, selected.path);
      showToast(`Pulled to project`, "success");
      await load();
    } catch (err) { showToast(tauriErr(err), "error"); }
  };

  const handlePush = async (projectSkillPath: string) => {
    try {
      await pushToLibrary(projectSkillPath);
      await refreshLibrary();
      showToast("Pushed to library", "success");
    } catch (err) { showToast(tauriErr(err), "error"); }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-3 border-b border-border-subtle dark:border-border-subtle-dark">
        <FolderGit2 size={18} className="text-text-faint dark:text-text-faint-dark" />
        <h2 className="text-h2 text-text-strong dark:text-text-strong-dark">Project Workspaces</h2>
        <div className="flex-1" />
        <Button variant="secondary" size="sm" leftIcon={<Plus size={13} />} onClick={handleAdd}>
          Add Project
        </Button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Project list */}
        <div className="w-56 flex-shrink-0 border-r border-border-subtle dark:border-border-subtle-dark overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 size={18} className="animate-spin text-text-faint dark:text-text-faint-dark" />
            </div>
          ) : projects.length === 0 ? (
            <div className="p-4 text-center">
              <p className="text-small text-text-muted dark:text-text-muted-dark">No projects yet.</p>
              <button onClick={handleAdd} className="text-small text-accent hover:underline cursor-pointer mt-1">
                Add one
              </button>
            </div>
          ) : (
            <div className="py-1">
              {projects.map((project) => (
                <div
                  key={project.path}
                  onClick={() => setSelected(project)}
                  className={[
                    "group flex items-center gap-2 px-3 py-2.5 cursor-pointer transition-colors duration-150",
                    selected?.path === project.path
                      ? "bg-active dark:bg-active-dark"
                      : "hover:bg-hover dark:hover:bg-hover-dark",
                  ].join(" ")}
                >
                  <Folder size={13} className="text-text-faint dark:text-text-faint-dark flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-body font-medium text-text-body dark:text-text-body-dark truncate">{project.name}</p>
                    <p className="text-tiny text-text-muted dark:text-text-muted-dark">
                      {project.skill_count} skill{project.skill_count !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleRemove(project); }}
                    className="opacity-0 group-hover:opacity-100 text-text-faint dark:text-text-faint-dark hover:text-status-error transition-opacity cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Project detail */}
        <div className="flex-1 overflow-y-auto">
          {!selected ? (
            <EmptyState
              icon={FolderGit2}
              title="Select a project"
              description="Register a project folder to manage its local skills separately from your global library."
              action={{ label: "Add Project", onClick: handleAdd }}
            />
          ) : (
            <div className="p-6">
              <div className="mb-5">
                <h3 className="text-h2 text-text-strong dark:text-text-strong-dark">{selected.name}</h3>
                <p className="text-tiny font-mono text-text-muted dark:text-text-muted-dark mt-0.5">{selected.path}</p>
                {selected.skills_dir ? (
                  <p className="text-tiny text-text-muted dark:text-text-muted-dark mt-1">
                    Skills at: <span className="font-mono">{selected.skills_dir}</span>
                  </p>
                ) : (
                  <p className="text-tiny text-status-warn mt-1">
                    No IDE skills folder found yet. Pull a skill to create one.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-6">
                {/* Project-local skills */}
                <div>
                  <h4 className="text-tiny font-semibold text-text-faint dark:text-text-faint-dark uppercase tracking-wider mb-3">
                    In this project ({projectSkills.length})
                  </h4>
                  {loadingSkills ? (
                    <Loader2 size={14} className="animate-spin text-text-faint dark:text-text-faint-dark" />
                  ) : projectSkills.length === 0 ? (
                    <p className="text-small text-text-muted dark:text-text-muted-dark">No local skills yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {projectSkills.map((skillPath) => {
                        const name = skillPath.split(/[\\/]/).pop() ?? skillPath;
                        return (
                          <div key={skillPath}
                            className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-border-subtle dark:border-border-subtle-dark text-body">
                            <span className="flex-1 truncate text-text-body dark:text-text-body-dark">{name}</span>
                            <button onClick={() => handlePush(skillPath)} title="Push to library"
                              className="text-text-faint dark:text-text-faint-dark hover:text-accent cursor-pointer">
                              <Upload size={12} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Library skills → pull to project */}
                <div>
                  <h4 className="text-tiny font-semibold text-text-faint dark:text-text-faint-dark uppercase tracking-wider mb-3">
                    Pull from library
                  </h4>
                  {librarySkills.length === 0 ? (
                    <p className="text-small text-text-muted dark:text-text-muted-dark">Library is empty.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {librarySkills.map((skill) => (
                        <div key={skill.path}
                          className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-border-subtle dark:border-border-subtle-dark text-body">
                          <span className="flex-1 truncate text-text-body dark:text-text-body-dark">{skill.name}</span>
                          <button onClick={() => handlePull(skill.path)} title="Pull to project"
                            className="text-text-faint dark:text-text-faint-dark hover:text-status-ok cursor-pointer">
                            <Download size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
