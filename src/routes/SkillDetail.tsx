import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { FileText, Edit2, Save, X, Plus, Download, CheckCircle, AlertCircle, Clock, Ban, ArrowLeft } from "lucide-react";
import ReactMarkdown from "react-markdown";
import Editor from "@monaco-editor/react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useAppStore } from "../store";
import { readSkill, writeSkill, addAsset, getInstallStatus, installSkill } from "../lib/invoke";
import { tauriErr } from "../lib/tauriErr";
import type { SkillDetail } from "../types";
import ValidationBadge from "../components/ValidationBadge";
import ConflictModal from "../components/ConflictModal";
import { Button } from "../components/ui";
import { tauriErr } from "../lib/tauriErr";
import { showToast } from "../components/Toast";

const STATUS_ICON = {
  current:  <CheckCircle size={13} className="text-status-ok" />,
  outdated: <Clock       size={13} className="text-status-warn" />,
  disabled: <Ban         size={13} className="text-status-disabled" />,
  missing:  <AlertCircle size={13} className="text-status-error" />,
};

export default function SkillDetail() {
  // Support both /library/:skillPath and legacy /skill/:skillPath
  const params = useParams<{ skillPath?: string }>();
  const encodedPath = params.skillPath;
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

  // Esc → back to library
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !editing && !conflict) {
        // Don't fire if a dialog is open
        if (!document.querySelector('[role="dialog"]')) {
          navigate("/library");
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [editing, conflict, navigate]);

  useEffect(() => {
    if (!skillPath) return;
    setLoading(true);
    readSkill(skillPath)
      .then((d) => { setDetail(d); setDraft(d.markdown); })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [skillPath]);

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
      .catch(() => {});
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
      showToast(tauriErr(err), "error");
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
      showToast(tauriErr(err), "error");
    }
  };

  const handleInstall = async (ideId: string, installPath: string, replace = false, renameTo?: string) => {
    try {
      const conflictInfo = await installSkill(skillPath, installPath, renameTo, replace);
      if (conflictInfo) {
        setConflict({ info: conflictInfo, ideId });
        return;
      }
      setIdeStatuses((prev) => ({ ...prev, [ideId]: "current" }));
      showToast(`Installed to ${detectedIdes.find((i) => i.id === ideId)?.name ?? ideId}`, "success");
    } catch (err) {
      showToast(tauriErr(err), "error");
    }
  };

  const handleInstallAll = async () => {
    for (const ide of detectedIdes) {
      if (ideStatuses[ide.id] === "current") continue;
      await handleInstall(ide.id, ide.install_path);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col h-full">
        <BreadcrumbBar skillName="Loading…" onBack={() => navigate("/library")} />
        <div className="flex-1 flex items-center justify-center text-text-muted dark:text-text-muted-dark text-small">
          Loading…
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="flex flex-col h-full">
        <BreadcrumbBar skillName={skillName} onBack={() => navigate("/library")} />
        <div className="flex-1 flex items-center justify-center p-12 text-center">
          <p className="text-status-error text-small">{error ?? "Could not load skill"}</p>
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
            handleInstall(ide.id, ide.install_path, true);
          }}
          onKeep={() => setConflict(null)}
          onRename={(name) => {
            const ide = detectedIdes.find((i) => i.id === conflict.ideId)!;
            setConflict(null);
            handleInstall(ide.id, ide.install_path, false, name);
          }}
        />
      )}

      {/* Header with breadcrumb */}
      <div className="flex items-center gap-3 px-6 py-3 border-b border-border-subtle dark:border-border-subtle-dark">
        <button
          onClick={() => navigate("/library")}
          className="text-text-faint dark:text-text-faint-dark hover:text-text-body dark:hover:text-text-body-dark cursor-pointer transition-colors"
          title="Back to Library (Esc)"
        >
          <ArrowLeft size={16} />
        </button>
        <nav className="flex items-center gap-1.5 text-small">
          <button
            onClick={() => navigate("/library")}
            className="text-text-muted dark:text-text-muted-dark hover:text-text-body dark:hover:text-text-body-dark cursor-pointer"
          >
            Library
          </button>
          <span className="text-text-faint dark:text-text-faint-dark">/</span>
          <span className="text-text-strong dark:text-text-strong-dark font-medium">{skillName}</span>
        </nav>
        {detail.meta?.source_url && (
          <span className="text-tiny text-text-faint dark:text-text-faint-dark truncate max-w-[180px]">
            {detail.meta.source_url.replace("https://", "")}
          </span>
        )}
        <div className="flex-1" />
        {!editing ? (
          <Button variant="secondary" size="sm" leftIcon={<Edit2 size={12} />} onClick={() => setEditing(true)}>
            Edit
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button variant="primary" size="sm" loading={saving} leftIcon={<Save size={12} />} onClick={save}>
              Save
            </Button>
            <Button variant="ghost" size="sm" leftIcon={<X size={12} />}
              onClick={() => { setEditing(false); setDraft(detail.markdown); }}>
              Cancel
            </Button>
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
        <div className="w-52 flex-shrink-0 border-l border-border-subtle dark:border-border-subtle-dark overflow-y-auto">
          {/* IDE install status */}
          {detectedIdes.length > 0 && (
            <div className="p-3 border-b border-border-subtle dark:border-border-subtle-dark">
              <div className="flex items-center justify-between mb-2">
                <p className="text-tiny font-semibold text-text-faint dark:text-text-faint-dark uppercase tracking-wider">IDEs</p>
                <button onClick={handleInstallAll} className="text-tiny text-accent hover:underline cursor-pointer">
                  Install all
                </button>
              </div>
              <div className="space-y-1">
                {detectedIdes.map((ide) => {
                  const st = (ideStatuses[ide.id] ?? "missing") as keyof typeof STATUS_ICON;
                  return (
                    <button
                      key={ide.id}
                      onClick={() => st !== "current" && handleInstall(ide.id, ide.install_path)}
                      className="w-full flex items-center gap-2 px-2 py-1 rounded text-small hover:bg-hover dark:hover:bg-hover-dark transition-colors cursor-pointer text-left"
                    >
                      {STATUS_ICON[st]}
                      <span className="truncate flex-1 text-text-body dark:text-text-body-dark">{ide.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Assets */}
          <div className="p-3 border-b border-border-subtle dark:border-border-subtle-dark">
            <div className="flex items-center justify-between mb-2">
              <p className="text-tiny font-semibold text-text-faint dark:text-text-faint-dark uppercase tracking-wider">Assets</p>
              <button onClick={handleAddAsset} className="text-text-faint dark:text-text-faint-dark hover:text-accent cursor-pointer">
                <Plus size={12} />
              </button>
            </div>
            {detail.assets.length === 0 ? (
              <p className="text-tiny text-text-faint dark:text-text-faint-dark">No assets</p>
            ) : (
              <div className="space-y-1">
                {detail.assets.map((a) => (
                  <div key={a.path} className="flex items-center gap-1.5 text-tiny text-text-muted dark:text-text-muted-dark">
                    <Download size={10} className="flex-shrink-0" />
                    <span className="truncate flex-1">{a.name}</span>
                    <span className="text-text-faint dark:text-text-faint-dark tabular-nums">{fmt(a.size)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Source metadata */}
          {detail.meta && (
            <div className="p-3">
              <p className="text-tiny font-semibold text-text-faint dark:text-text-faint-dark uppercase tracking-wider mb-2">Source</p>
              <dl className="space-y-1 text-tiny">
                <Row label="type" value={detail.meta.source_type} />
                {detail.meta.source_ref && <Row label="ref" value={detail.meta.source_ref} mono />}
                {detail.meta.source_commit && <Row label="commit" value={detail.meta.source_commit.slice(0, 8)} mono />}
                <Row label="imported" value={new Date(detail.meta.imported_at).toLocaleDateString()} />
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function BreadcrumbBar({ skillName, onBack }: { skillName: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3 px-6 py-3 border-b border-border-subtle dark:border-border-subtle-dark">
      <button onClick={onBack} className="text-text-faint dark:text-text-faint-dark hover:text-text-body dark:hover:text-text-body-dark cursor-pointer">
        <ArrowLeft size={16} />
      </button>
      <FileText size={16} className="text-text-faint dark:text-text-faint-dark" />
      <span className="text-h2 text-text-strong dark:text-text-strong-dark">{skillName}</span>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex gap-1.5">
      <dt className="text-text-faint dark:text-text-faint-dark w-12 flex-shrink-0">{label}</dt>
      <dd className={`text-text-muted dark:text-text-muted-dark truncate ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}

function fmt(n: number) {
  if (n < 1024) return `${n}B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)}KB`;
  return `${(n / 1024 / 1024).toFixed(1)}MB`;
}
