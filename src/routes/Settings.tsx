import { useState } from "react";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { openPath } from "@tauri-apps/plugin-opener";
import { Settings as SettingsIcon, Moon, Sun, Monitor, Archive, Plus, Trash2, AlertCircle, FileText } from "lucide-react";
import { useAppStore } from "../store";
import { exportLibraryZip, getLogDir } from "../lib/invoke";
import { tauriErr } from "../lib/tauriErr";
import { showToast } from "../components/Toast";
import type { Theme } from "../types";

const THEME_OPTIONS: { value: Theme; icon: typeof Sun; label: string }[] = [
  { value: "light",  icon: Sun,     label: "Light"  },
  { value: "dark",   icon: Moon,    label: "Dark"   },
  { value: "system", icon: Monitor, label: "System" },
];

function Section({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-8">
      <div className="flex items-baseline justify-between mb-3">
        <h3 className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
          {title}
        </h3>
        {hint && <p className="text-xs text-gray-300 dark:text-gray-600 font-mono">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function ErrorBanner({ msg, onDismiss }: { msg: string; onDismiss: () => void }) {
  return (
    <div className="flex items-start gap-2 p-3 mb-6 rounded-md bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
      <AlertCircle size={16} className="text-red-500 flex-shrink-0 mt-0.5" />
      <div className="flex-1 text-sm text-red-700 dark:text-red-300">{msg}</div>
      <button onClick={onDismiss} className="text-red-500 hover:text-red-700 text-xs">dismiss</button>
    </div>
  );
}

export default function Settings() {
  const config = useAppStore((s) => s.config);
  const detectedIdes = useAppStore((s) => s.detectedIdes);
  const patchConfig = useAppStore((s) => s.patchConfig);
  const refreshIdes = useAppStore((s) => s.refreshIdes);

  const [error, setError] = useState<string | null>(null);
  const [newCustomIde, setNewCustomIde] = useState({ id: "", name: "", path: "" });

  if (!config) {
    return (
      <div className="flex items-center justify-center h-full text-gray-400 text-sm">
        Loading config…
      </div>
    );
  }

  const wrap = async (fn: () => Promise<void>) => {
    try {
      setError(null);
      await fn();
    } catch (err) {
      setError(tauriErr(err));
    }
  };

  const setTheme = (theme: Theme) =>
    wrap(() => patchConfig((cfg) => { cfg.settings.theme = theme; }));

  const pickLibraryPath = () =>
    wrap(async () => {
      const picked = await openDialog({ directory: true, multiple: false });
      if (typeof picked === "string") {
        await patchConfig((cfg) => { cfg.settings.library_path = picked; });
      }
    });

  const setIdeOverride = (ideId: string, path: string) =>
    wrap(async () => {
      await patchConfig((cfg) => {
        if (path) cfg.settings.ide_overrides[ideId] = path;
        else delete cfg.settings.ide_overrides[ideId];
      });
      await refreshIdes();
    });

  const pickIdeOverride = (ideId: string) =>
    wrap(async () => {
      const picked = await openDialog({ directory: true, multiple: false });
      if (typeof picked === "string") {
        await setIdeOverride(ideId, picked);
      }
    });

  const addCustomIde = () =>
    wrap(async () => {
      const { id, name, path } = newCustomIde;
      if (!id || !name || !path) {
        throw new Error("All three fields are required");
      }
      const slug = id.toLowerCase().replace(/[^a-z0-9-]/g, "-");
      await patchConfig((cfg) => {
        if (cfg.settings.custom_ides.some((c) => c.id === slug)) {
          throw new Error(`Custom IDE id '${slug}' already exists`);
        }
        cfg.settings.custom_ides.push({ id: slug, name, install_path: path });
      });
      await refreshIdes();
      setNewCustomIde({ id: "", name: "", path: "" });
    });

  const removeCustomIde = (idx: number) =>
    wrap(async () => {
      await patchConfig((cfg) => { cfg.settings.custom_ides.splice(idx, 1); });
      await refreshIdes();
    });

  const toggleSource = (id: string) =>
    wrap(() => patchConfig((cfg) => {
      const src = cfg.marketplace_sources.find((s) => s.id === id);
      if (src) src.enabled = !src.enabled;
    }));

  const removeSource = (id: string) =>
    wrap(() => patchConfig((cfg) => {
      cfg.marketplace_sources = cfg.marketplace_sources.filter((s) => s.id !== id);
    }));

  const openLogFolder = () =>
    wrap(async () => {
      const logDir = await getLogDir();
      try {
        await openPath(logDir);
      } catch {
        // If the dir doesn't exist yet (no logs written), open its parent
        const parent = logDir.replace(/[\\/]logs[\\/]?$/, "");
        await openPath(parent);
      }
    });

  const exportZip = () =>
    wrap(async () => {
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const dest = await saveDialog({
        defaultPath: `ai-skills-backup-${today}.zip`,
        filters: [{ name: "ZIP Archive", extensions: ["zip"] }],
      });
      if (!dest) return; // user cancelled
      await exportLibraryZip(dest);
      showToast(`Library exported to ${dest}`, "success");
    });

  const isDetected = (id: string) => detectedIdes.find((i) => i.id === id)?.detected ?? false;
  const detectedPath = (id: string) => detectedIdes.find((i) => i.id === id)?.install_path;

  const builtInIds = ["claude-code","claude-desktop","cursor","codex","windsurf","vscode-copilot","cline","roocode"];
  const builtInOverrides = builtInIds.map((id) => ({
    id,
    name: detectedIdes.find((i) => i.id === id)?.name ?? id,
    override: config.settings.ide_overrides[id],
    path: detectedPath(id),
    detected: isDetected(id),
  }));

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <SettingsIcon size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold">Settings</h2>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6 max-w-3xl">
        {error && <ErrorBanner msg={error} onDismiss={() => setError(null)} />}

        {/* Theme */}
        <Section title="Appearance">
          <div className="flex gap-2">
            {THEME_OPTIONS.map(({ value, icon: Icon, label }) => (
              <button
                key={value}
                onClick={() => setTheme(value)}
                className={[
                  "flex items-center gap-2 px-3 py-2 text-sm rounded-md border transition-colors",
                  config.settings.theme === value
                    ? "border-blue-500 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                    : "border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700",
                ].join(" ")}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>
        </Section>

        {/* Library path */}
        <Section title="Library Path">
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={config.settings.library_path}
              className="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                         bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-mono"
            />
            <button
              onClick={pickLibraryPath}
              className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                         text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              Browse…
            </button>
          </div>
        </Section>

        {/* Detected IDEs (built-in adapters) */}
        <Section title="IDE Detection" hint="Phase 1 — detect_ides()">
          <div className="space-y-1.5">
            {builtInOverrides.map(({ id, name, override, path, detected }) => (
              <div
                key={id}
                className="flex items-center gap-3 px-3 py-2 rounded-md
                           bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              >
                <span
                  className={`w-2 h-2 rounded-full flex-shrink-0 ${
                    detected ? "bg-green-500" : override ? "bg-yellow-500" : "bg-gray-300 dark:bg-gray-600"
                  }`}
                  title={detected ? "Detected" : override ? "Manual override (path missing?)" : "Not detected"}
                />
                <span className="text-sm font-medium w-40 flex-shrink-0">{name}</span>
                <span className="text-xs text-gray-400 dark:text-gray-500 font-mono truncate flex-1">
                  {path ?? "(not detected)"}
                </span>
                <button
                  onClick={() => pickIdeOverride(id)}
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                  title="Pick a custom path for this IDE"
                >
                  {override ? "change…" : "override…"}
                </button>
                {override && (
                  <button
                    onClick={() => setIdeOverride(id, "")}
                    className="text-xs text-gray-400 hover:text-red-500"
                    title="Clear override"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            onClick={() => wrap(refreshIdes)}
            className="mt-3 text-sm text-blue-600 dark:text-blue-400 hover:underline"
          >
            Re-scan IDEs
          </button>
        </Section>

        {/* Custom IDEs */}
        <Section title="Custom IDEs">
          {config.settings.custom_ides.length === 0 ? (
            <p className="text-sm text-gray-400 mb-3">No custom IDEs configured.</p>
          ) : (
            <div className="space-y-1.5 mb-3">
              {config.settings.custom_ides.map((c, idx) => {
                const exists = isDetected(c.id);
                return (
                  <div
                    key={c.id}
                    className="flex items-center gap-3 px-3 py-2 rounded-md
                               bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  >
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${exists ? "bg-green-500" : "bg-red-500"}`} />
                    <span className="text-sm font-medium w-40">{c.name}</span>
                    <span className="text-xs text-gray-400 dark:text-gray-500 font-mono truncate flex-1">
                      {c.install_path}
                    </span>
                    <button
                      onClick={() => removeCustomIde(idx)}
                      className="text-xs text-gray-400 hover:text-red-500"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <input
              value={newCustomIde.id}
              onChange={(e) => setNewCustomIde((s) => ({ ...s, id: e.target.value }))}
              placeholder="id (e.g. my-ide)"
              className="px-2 py-1.5 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                         bg-white dark:bg-gray-800"
            />
            <input
              value={newCustomIde.name}
              onChange={(e) => setNewCustomIde((s) => ({ ...s, name: e.target.value }))}
              placeholder="display name"
              className="px-2 py-1.5 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                         bg-white dark:bg-gray-800"
            />
            <div className="flex gap-1">
              <input
                value={newCustomIde.path}
                onChange={(e) => setNewCustomIde((s) => ({ ...s, path: e.target.value }))}
                placeholder="install path"
                className="flex-1 px-2 py-1.5 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                           bg-white dark:bg-gray-800 font-mono"
              />
              <button
                onClick={() => wrap(async () => {
                  const picked = await openDialog({ directory: true, multiple: false });
                  if (typeof picked === "string") setNewCustomIde((s) => ({ ...s, path: picked }));
                })}
                className="px-2 py-1.5 text-xs border border-gray-200 dark:border-gray-600 rounded-md
                           text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                …
              </button>
            </div>
          </div>
          <button
            onClick={addCustomIde}
            className="mt-2 flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
                       bg-blue-600 hover:bg-blue-700 text-white transition-colors"
          >
            <Plus size={14} /> Add Custom IDE
          </button>
        </Section>

        {/* Marketplace sources */}
        <Section title="Marketplace Sources">
          {config.marketplace_sources.map((src) => (
            <div
              key={src.id}
              className="flex items-center gap-3 px-3 py-2 rounded-md mb-1.5
                         bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            >
              <button
                onClick={() => toggleSource(src.id)}
                className={`w-2 h-2 rounded-full flex-shrink-0 ${src.enabled ? "bg-green-500" : "bg-gray-300 dark:bg-gray-600"}`}
                title={src.enabled ? "Enabled (click to disable)" : "Disabled (click to enable)"}
              />
              <span className="text-sm font-medium flex-1">{src.name}</span>
              <span className="text-xs text-gray-400 dark:text-gray-500">{src.type}</span>
              {src.repo && <span className="text-xs text-gray-400 dark:text-gray-500 font-mono">{src.repo}</span>}
              <button
                onClick={() => removeSource(src.id)}
                className="text-xs text-gray-400 hover:text-red-500"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </Section>

        {/* Backup & logs */}
        <Section title="Backup & Diagnostics">
          <div className="flex gap-2">
            <button
              onClick={exportZip}
              className="flex items-center gap-2 px-4 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                         text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
              <Archive size={14} />
              Export Library as ZIP
            </button>
            <button
              onClick={openLogFolder}
              className="flex items-center gap-2 px-4 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                         text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              <FileText size={14} />
              Open Logs
            </button>
          </div>
        </Section>
      </div>
    </div>
  );
}
