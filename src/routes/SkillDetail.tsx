import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, FileText, Edit2, Save, X, Plus, Download, CheckCircle, AlertCircle, Clock, Ban } from "lucide-react";
import ReactMarkdown from "react-markdown";
import Editor from "@monaco-editor/react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useAppStore } from "../store";
import { readSkill, writeSkill, addAsset, getInstallStatus, installSkill } from "../lib/invoke";
import type { SkillDetail } from "../types";
import ValidationBadge from "../components/ValidationBadge";
import ConflictModal from "../components/ConflictModal";
import { showToast } from "../components/Toast";

const STATUS_ICON = {
  current:  <CheckCircle size={14} className="text-green-500" />,
  outdated: <Clock       size={14} className="text-yellow-500" />,
  disabled: <Ban         size={14} className="text-gray-400" />,
  missing:  <AlertCircle size={14} className="text-red-400" />,
};

export default function SkillDetail() {
  const { skillPath: encodedPath } = useParams<{ skillPath: string }>();
  const skillPath = encodedPath ? decodeURIComponent(encodedPath) : "";
  const navigate = useNavigate();

  const detectedIdes = useAppStore((s) => s.detectedIdes);
  const theme = useAppStore((s) => s.theme());
  const refreshLibrary = useAppStore((s) => s.refreshLibrary);

  const [detail, setDetail] = useState<SkillDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [ideStatuses, setIdeStatuses] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState<{ info: import("../types").ConflictInfo; ideId: string } | null>(null);

  const skillName = skillPath.split(/[\\/]/).pop() ?? "";

  useEffect(() => {
    if (!skillPath) return;
    setLoading(true);
    readSkill(skillPath)
      .then((d) => { setDetail(d); setDraft(d.markdown); })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [skillPath]);

  // Load install status for each IDE
  useEffect(() => {
    if (detectedIdes.length === 0) return;
    const ideTargets: [string, string][] = detectedIdes.map((ide) => [ide.id, ide.install_path]);
    const libRoot = skillPath.split(/[\\/]/).slice(0, -1).join("/");
    getInstallStatus(libRoot, ideTargets)
      .then((entries) => {
        const map: Record<string, string> = {};
        entries.filter((e) => e.skill_name === skillName).forEach((e) => { map[e.ide_id] = e.status; });
        setIdeStatuses(map);
      })
      .catch(() => {}); // non-critical
  }, [skillPath, skillName, detectedIdes]);

  const save = async () => {
    setSaving(true);
    try {
      await writeSkill(skillPath, draft);
      setDetail((d) => d ? { ...d, markdown: draft } : d);
      setEditing(false);
      await refreshLibrary();
      showToast("Saved", "success");
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleAddAsset = async () => {
    const file = await openDialog({ multiple: false, directory: false });
    if (!file || typeof file !== "string") return;
    try {
      await addAsset(skillPath, file);
      const updated = await readSkill(skillPath);
      setDetail(updated);
      showToast("Asset added", "success");
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handleInstallToIde = async (ideId: string, installPath: string, replace = false, renameTo?: string) => {
    try {
      const conflictInfo = await installSkill(skillPath, installPath, renameTo, replace);
      if (conflictInfo) {
        setConflict({ info: conflictInfo, ideId });
        return;
      }
      setIdeStatuses((prev) => ({ ...prev, [ideId]: "current" }));
      showToast(`Installed to ${detectedIdes.find((i) => i.id === ideId)?.name ?? ideId}`, "success");
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handleInstallAll = async () => {
    for (const ide of detectedIdes) {
      const status = ideStatuses[ide.id];
      if (status === "current") continue;
      await handleInstallToIde(ide.id, ide.install_path);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center h-full text-gray-400 text-sm">
        Loading…
      </div>
    );
  }
  if (error || !detail) {
    return (
      <div className="flex flex-col h-full">
        <Header skillName={skillName} onBack={() => navigate(-1)} />
        <div className="flex-1 flex items-center justify-center p-12 text-center">
          <p className="text-red-500 text-sm">{error ?? "Could not load skill"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {conflict && (
        <ConflictModal
          conflict={conflict.info}
          onReplace={() => {
            const ide = detectedIdes.find((i) => i.id === conflict.ideId)!;
            setConflict(null);
            handleInstallToIde(ide.id, ide.install_path, true);
          }}
          onKeep={() => setConflict(null)}
          onRename={(name) => {
            const ide = detectedIdes.find((i) => i.id === conflict.ideId)!;
            setConflict(null);
            handleInstallToIde(ide.id, ide.install_path, false, name);
          }}
        />
      )}

      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <button onClick={() => navigate(-1)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
          <ArrowLeft size={18} />
        </button>
        <FileText size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold flex-1 truncate">{skillName}</h2>
        {detail.meta?.source_url && (
          <a
            href={detail.meta.source_url}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-blue-500 hover:underline truncate max-w-[200px]"
          >
            {detail.meta.source_url.replace("https://", "")}
          </a>
        )}
        {!editing ? (
          <button
            onClick={() => setEditing(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                       text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            <Edit2 size={13} /> Edit
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={save}
              disabled={saving}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
                         bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
            >
              <Save size={13} /> {saving ? "Saving…" : "Save"}
            </button>
            <button
              onClick={() => { setEditing(false); setDraft(detail.markdown); }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                         text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
            >
              <X size={13} /> Cancel
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Main content */}
        <div className="flex-1 overflow-y-auto">
          {editing ? (
            <Editor
              height="100%"
              defaultLanguage="markdown"
              value={draft}
              onChange={(v) => setDraft(v ?? "")}
              theme={theme === "dark" ? "vs-dark" : "light"}
              options={{ minimap: { enabled: false }, wordWrap: "on", fontSize: 13 }}
            />
          ) : (
            <div className="prose dark:prose-invert prose-sm max-w-none p-6">
              <ReactMarkdown>{detail.markdown}</ReactMarkdown>
            </div>
          )}
        </div>

        {/* Right panel */}
        <div className="w-56 flex-shrink-0 border-l border-gray-200 dark:border-gray-700 overflow-y-auto">
          {/* IDE install status */}
          {detectedIdes.length > 0 && (
            <div className="p-4 border-b border-gray-100 dark:border-gray-800">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">IDEs</p>
                <button
                  onClick={handleInstallAll}
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Install all
                </button>
              </div>
              <div className="space-y-1.5">
                {detectedIdes.map((ide) => {
                  const st = (ideStatuses[ide.id] ?? "missing") as "current" | "outdated" | "disabled" | "missing";
                  return (
                    <button
                      key={ide.id}
                      onClick={() => st !== "current" && handleInstallToIde(ide.id, ide.install_path)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs
                                 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-left"
                    >
                      {STATUS_ICON[st]}
                      <span className="truncate flex-1 text-gray-700 dark:text-gray-300">{ide.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Assets */}
          <div className="p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Assets</p>
              <button onClick={handleAddAsset} className="text-gray-400 hover:text-blue-500">
                <Plus size={13} />
              </button>
            </div>
            {detail.assets.length === 0 ? (
              <p className="text-xs text-gray-400">No assets</p>
            ) : (
              <div className="space-y-1">
                {detail.assets.map((a) => (
                  <div key={a.path} className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400">
                    <Download size={11} className="flex-shrink-0" />
                    <span className="truncate flex-1">{a.name}</span>
                    <span className="text-gray-400">{formatBytes(a.size)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Source metadata */}
          {detail.meta && (
            <div className="p-4 border-t border-gray-100 dark:border-gray-800">
              <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">Source</p>
              <dl className="space-y-1 text-xs">
                <div className="flex gap-1">
                  <dt className="text-gray-400">type</dt>
                  <dd className="text-gray-600 dark:text-gray-400 font-mono">{detail.meta.source_type}</dd>
                </div>
                {detail.meta.source_ref && (
                  <div className="flex gap-1">
                    <dt className="text-gray-400">ref</dt>
                    <dd className="text-gray-600 dark:text-gray-400 font-mono">{detail.meta.source_ref}</dd>
                  </div>
                )}
                {detail.meta.source_commit && (
                  <div className="flex gap-1">
                    <dt className="text-gray-400">commit</dt>
                    <dd className="text-gray-600 dark:text-gray-400 font-mono truncate">{detail.meta.source_commit.slice(0, 8)}</dd>
                  </div>
                )}
                <div className="flex gap-1">
                  <dt className="text-gray-400">imported</dt>
                  <dd className="text-gray-600 dark:text-gray-400">{new Date(detail.meta.imported_at).toLocaleDateString()}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Header({ skillName, onBack }: { skillName: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
      <button onClick={onBack} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
        <ArrowLeft size={18} />
      </button>
      <FileText size={18} className="text-gray-400" />
      <h2 className="text-base font-semibold">{skillName}</h2>
    </div>
  );
}

function formatBytes(n: number) {
  if (n < 1024) return `${n}B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)}KB`;
  return `${(n / 1024 / 1024).toFixed(1)}MB`;
}
