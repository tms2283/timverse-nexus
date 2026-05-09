import { Settings as SettingsIcon, Moon, Sun, Monitor, Archive } from "lucide-react";
import { useAppStore } from "../store";
import type { Theme } from "../types";

const THEME_OPTIONS: { value: Theme; icon: typeof Sun; label: string }[] = [
  { value: "light",  icon: Sun,     label: "Light"  },
  { value: "dark",   icon: Moon,    label: "Dark"   },
  { value: "system", icon: Monitor, label: "System" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h3 className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-3">
        {title}
      </h3>
      {children}
    </div>
  );
}

export default function Settings() {
  const { config, theme, detectedIdes, setTheme } = useAppStore();

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <SettingsIcon size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold">Settings</h2>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6 max-w-2xl">
        {/* Theme */}
        <Section title="Appearance">
          <div className="flex gap-2">
            {THEME_OPTIONS.map(({ value, icon: Icon, label }) => (
              <button
                key={value}
                onClick={() => setTheme(value)}
                className={[
                  "flex items-center gap-2 px-3 py-2 text-sm rounded-md border transition-colors",
                  theme === value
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
        <Section title="Library">
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={config?.settings.library_path ?? "~/ai-skills"}
              className="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                         bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-mono"
            />
            <button className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                               text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
              Browse…
            </button>
          </div>
        </Section>

        {/* Detected IDEs */}
        <Section title="Detected IDEs">
          {detectedIdes.length === 0 ? (
            <p className="text-sm text-gray-400">No IDEs detected yet.</p>
          ) : (
            <div className="space-y-2">
              {detectedIdes.map((ide) => (
                <div key={ide.id} className="flex items-center gap-3 px-3 py-2 rounded-md
                                              bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                  <span className="w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
                  <span className="text-sm font-medium w-32">{ide.name}</span>
                  <span className="text-xs text-gray-400 dark:text-gray-500 font-mono truncate flex-1">
                    {ide.install_path}
                  </span>
                </div>
              ))}
            </div>
          )}
          <button className="mt-3 text-sm text-blue-600 dark:text-blue-400 hover:underline">
            Re-scan IDEs
          </button>
          <p className="text-xs text-gray-300 dark:text-gray-600 mt-2 font-mono">Phase 1 — detect_ides()</p>
        </Section>

        {/* Marketplace sources */}
        <Section title="Marketplace Sources">
          {(config?.marketplace_sources ?? []).map((src) => (
            <div key={src.id} className="flex items-center gap-3 px-3 py-2 rounded-md mb-2
                                          bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${src.enabled ? "bg-green-500" : "bg-gray-300"}`} />
              <span className="text-sm font-medium">{src.name}</span>
              <span className="text-xs text-gray-400 dark:text-gray-500 ml-auto">{src.type}</span>
            </div>
          ))}
        </Section>

        {/* Export */}
        <Section title="Backup">
          <button className="flex items-center gap-2 px-4 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                             text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
            <Archive size={14} />
            Export Library as ZIP
          </button>
          <p className="text-xs text-gray-300 dark:text-gray-600 mt-2 font-mono">Phase 7 — export_library_zip()</p>
        </Section>
      </div>
    </div>
  );
}
