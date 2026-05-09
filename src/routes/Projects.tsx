import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { FolderGit2, Plus, Upload, Download, Trash2, ChevronRight, Loader2, Folder } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { listProjects, addProject, removeProject, pullToProject, pushToLibrary } from "../lib/invoke";
import type { ProjectDetail } from "../lib/invoke";
import { useAppStore } from "../store";
import { showToast } from "../components/Toast";
import { readSkill } from "../lib/invoke";

export default function Projects() {
  const navigate = useNavigate();
  const refreshLibrary = useAppStore((s) => s.refreshLibrary);

  const [projects, setProjects] = useState<ProjectDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ProjectDetail | null>(null);
  const [projectSkills, setProjectSkills] = useState<string[]>([]);
  const [loadingSkills, setLoadingSkills] = useState(false);

  const load = async () => {
    try {
      const list = await listProjects();
      setProjects(list);
      // Re-select updated version if selected
      if (selected) {
        const updated = list.find((p) => p.path === selected.path);
        if (updated) setSelected(updated);
      }
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // When a project is selected, scan its skills_dir for skill folders
  useEffect(() => {
    if (!selected?.skills_dir) {
      setProjectSkills([]);
      return;
    }
    setLoadingSkills(true);
    // We use the Tauri FS API indirectly via the library scanner trick:
    // scan the skills_dir using a read_dir pattern. For now we use
    // list via scan_library — it works on any directory.
    import("../lib/invoke").then(async (m) => {
      try {
        const skills = await m.scanLibrary(selected!.skills_dir!);
        setProjectSkills(skills.map((s) => s.path));
      } catch {
        setProjectSkills([]);
      } finally {
        setLoadingSkills(false);
      }
    });
  }, [selected?.skills_dir]);

  const handleAdd = async () => {
    const dir = await openDialog({ directory: true, multiple: false });
    if (typeof dir !== "string") return;
    try {
      await addProject(dir);
      await load();
      showToast("Project registered", "success");
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handleRemove = async (project: ProjectDetail) => {
    if (!confirm(`Remove project "${project.name}" from the list?\n(This will not delete any files.)`)) return;
    try {
      await removeProject(project.path);
      if (selected?.path === project.path) setSelected(null);
      await load();
      showToast("Project removed", "info");
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handlePull = async (skillPath: string) => {
    if (!selected) return;
    try {
      const dest = await pullToProject(skillPath, selected.path);
      showToast(`Pulled to ${dest}`, "success");
      await load();
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handlePush = async (projectSkillPath: string) => {
    try {
      const dest = await pushToLibrary(projectSkillPath);
      await refreshLibrary();
      showToast(`Pushed to library: ${dest}`, "success");
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const librarySkills = useAppStore((s) => s.librarySkills);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <FolderGit2 size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold">Project Workspaces</h2>
        <div className="flex-1" />
        <button
          onClick={handleAdd}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
                     border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300
                     hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
        >
          <Plus size={14} />
          Add Project
        </button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Project list */}
        <div className="w-56 flex-shrink-0 border-r border-gray-200 dark:border-gray-700 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 size={18} className="animate-spin text-gray-400" />
            </div>
          ) : projects.length === 0 ? (
            <div className="p-4 text-center text-sm text-gray-400">
              No projects registered.<br />
              <button onClick={handleAdd} className="text-blue-500 hover:underline mt-2">Add one</button>
            </div>
          ) : (
            <div className="py-1">
              {projects.map((project) => (
                <div
                  key={project.path}
                  className={[
                    "group flex items-center gap-2 px-3 py-2.5 cursor-pointer transition-colors",
                    selected?.path === project.path
                      ? "bg-blue-50 dark:bg-blue-900/30"
                      : "hover:bg-gray-50 dark:hover:bg-gray-800",
                  ].join(" ")}
                  onClick={() => setSelected(project)}
                >
                  <Folder size={14} className="text-gray-400 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate">{project.name}</p>
                    <p className="text-xs text-gray-400">{project.skill_count} skill{project.skill_count !== 1 ? "s" : ""}</p>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleRemove(project); }}
                    className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 transition-opacity"
                    title="Remove project"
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
            <div className="flex flex-col items-center justify-center h-full p-12 text-center">
              <FolderGit2 size={40} className="text-gray-300 dark:text-gray-600 mb-4" />
              <p className="text-gray-500 dark:text-gray-400">Select a project to see its skills</p>
            </div>
          ) : (
            <div className="p-6">
              <div className="mb-6">
                <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">{selected.name}</h3>
                <p className="text-xs text-gray-400 font-mono mt-0.5">{selected.path}</p>
                {selected.skills_dir ? (
                  <p className="text-xs text-gray-400 mt-1">Skills at: <span className="font-mono">{selected.skills_dir}</span></p>
                ) : (
                  <p className="text-xs text-yellow-500 mt-1">No IDE skills folder found yet. Pull a skill to create one.</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-6">
                {/* Project-local skills → push to library */}
                <div>
                  <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">
                    In this project ({projectSkills.length})
                  </h4>
                  {loadingSkills ? (
                    <Loader2 size={16} className="animate-spin text-gray-400" />
                  ) : projectSkills.length === 0 ? (
                    <p className="text-sm text-gray-400">No local skills yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {projectSkills.map((skillPath) => {
                        const name = skillPath.split(/[\\/]/).pop() ?? skillPath;
                        return (
                          <div key={skillPath}
                            className="flex items-center gap-2 px-3 py-2 rounded-md border border-gray-200 dark:border-gray-700 text-sm">
                            <span className="flex-1 truncate text-gray-700 dark:text-gray-300">{name}</span>
                            <button
                              onClick={() => handlePush(skillPath)}
                              title="Push to library"
                              className="text-gray-400 hover:text-blue-500 transition-colors"
                            >
                              <Upload size={13} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Library skills → pull to project */}
                <div>
                  <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">
                    Pull from library
                  </h4>
                  {librarySkills.length === 0 ? (
                    <p className="text-sm text-gray-400">Library is empty.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {librarySkills.map((skill) => (
                        <div key={skill.path}
                          className="flex items-center gap-2 px-3 py-2 rounded-md border border-gray-200 dark:border-gray-700 text-sm">
                          <span className="flex-1 truncate text-gray-700 dark:text-gray-300">{skill.name}</span>
                          <button
                            onClick={() => handlePull(skill.path)}
                            title="Pull to project"
                            className="text-gray-400 hover:text-green-500 transition-colors"
                          >
                            <Download size={13} />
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
