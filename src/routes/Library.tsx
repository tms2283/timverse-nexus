import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Search, Plus, Tag, X, Loader2 } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useAppStore } from "../store";
import { writeSkill, importFromUrl } from "../lib/invoke";
import ValidationBadge from "../components/ValidationBadge";
import { showToast } from "../components/Toast";

export default function Library() {
  const navigate = useNavigate();
  const config = useAppStore((s) => s.config);
  const librarySkills = useAppStore((s) => s.librarySkills);
  const refreshLibrary = useAppStore((s) => s.refreshLibrary);
  const activeScenario = useAppStore((s) => s.activeScenario());
  const scenarioSkills = useAppStore((s) => s.scenarioSkills());

  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);

  // Refresh library whenever the library path changes
  useEffect(() => {
    if (config) refreshLibrary();
  }, [config?.settings.library_path]);

  const isUrl = query.startsWith("https://") || query.startsWith("http://");

  // All unique tags across all skills
  const allTags = useMemo(() => {
    const set = new Set<string>();
    librarySkills.forEach((s) => s.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [librarySkills]);

  // Filtered skills
  const filtered = useMemo(() => {
    let skills = librarySkills;

    // Filter by scenario (null = all)
    if (scenarioSkills !== null) {
      skills = skills.filter((s) => scenarioSkills.includes(s.name));
    }
    // Filter by search query
    if (query && !isUrl) {
      const q = query.toLowerCase();
      skills = skills.filter((s) => s.name.toLowerCase().includes(q));
    }
    // Filter by tag
    if (activeTag) {
      skills = skills.filter((s) => s.tags.includes(activeTag));
    }

    return skills;
  }, [librarySkills, scenarioSkills, query, activeTag, isUrl]);

  const handleImportUrl = async () => {
    if (!isUrl || !query.trim()) return;
    setImporting(true);
    try {
      const dest = await importFromUrl(query.trim());
      showToast(`Imported skill to ${dest}`, "success");
      setQuery("");
      await refreshLibrary();
      // Navigate to the new skill
      navigate(`/skill/${encodeURIComponent(dest)}`);
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setImporting(false);
    }
  };

  const handleNewSkill = async () => {
    const name = prompt("Skill name (will become the folder name):");
    if (!name?.trim()) return;
    const slug = name.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    if (!slug) { showToast("Invalid skill name", "error"); return; }

    const skillPath = `${config!.settings.library_path}/${slug}`;
    const blank = `---
name: ${slug}
description: ""
tags: []
---

# ${name.trim()}

> Describe what this skill does and when to use it.
`;
    try {
      await writeSkill(skillPath, blank);
      await refreshLibrary();
      navigate(`/skill/${encodeURIComponent(skillPath)}`);
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <BookOpen size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold">Library</h2>
        {activeScenario !== "All Skills" && (
          <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
            {activeScenario}
          </span>
        )}
        <div className="flex-1" />
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && isUrl && handleImportUrl()}
            placeholder="Search or paste GitHub URL…"
            className={[
              "pl-8 pr-3 py-1.5 text-sm border rounded-md w-72",
              "bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100",
              "placeholder:text-gray-400 focus:outline-none focus:ring-1",
              isUrl
                ? "border-blue-400 focus:ring-blue-500"
                : "border-gray-200 dark:border-gray-600 focus:ring-blue-500",
            ].join(" ")}
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X size={12} />
            </button>
          )}
        </div>

        {isUrl ? (
          <button
            onClick={handleImportUrl}
            disabled={importing}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
                       bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition-colors"
          >
            {importing ? <Loader2 size={14} className="animate-spin" /> : null}
            Import URL
          </button>
        ) : (
          <button
            onClick={handleNewSkill}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
                       bg-blue-600 hover:bg-blue-700 text-white transition-colors"
          >
            <Plus size={14} />
            New Skill
          </button>
        )}
      </div>

      {/* Tag filter chips */}
      {allTags.length > 0 && (
        <div className="flex items-center gap-1.5 px-6 py-2 border-b border-gray-100 dark:border-gray-800 overflow-x-auto">
          <Tag size={12} className="text-gray-400 flex-shrink-0" />
          {allTags.map((tag) => (
            <button
              key={tag}
              onClick={() => setActiveTag(activeTag === tag ? null : tag)}
              className={[
                "px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors",
                activeTag === tag
                  ? "bg-blue-600 text-white"
                  : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600",
              ].join(" ")}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {/* Skill grid or empty state */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 size={24} className="animate-spin text-gray-400" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-12">
          <BookOpen size={40} className="text-gray-300 dark:text-gray-600 mb-4" />
          {librarySkills.length === 0 ? (
            <>
              <p className="text-gray-500 dark:text-gray-400 font-medium">Your library is empty</p>
              <p className="text-sm text-gray-400 dark:text-gray-500 mt-1 max-w-xs">
                Add skills from the Marketplace, paste a GitHub URL above, or create one from scratch.
              </p>
            </>
          ) : (
            <p className="text-gray-500 dark:text-gray-400 font-medium">No skills match your filters</p>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filtered.map((skill) => (
              <button
                key={skill.path}
                onClick={() => navigate(`/skill/${encodeURIComponent(skill.path)}`)}
                className="text-left p-4 rounded-lg border border-gray-200 dark:border-gray-700
                           bg-white dark:bg-gray-800/50 hover:bg-gray-50 dark:hover:bg-gray-800
                           hover:border-blue-300 dark:hover:border-blue-600 transition-all group"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="font-medium text-sm text-gray-900 dark:text-gray-100 truncate flex-1">
                    {skill.name}
                  </span>
                  <ValidationBadge status={skill.validation_status} messages={skill.validation_messages} size="xs" />
                </div>

                {skill.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {skill.tags.slice(0, 3).map((t) => (
                      <span key={t} className="text-[10px] px-1.5 py-0.5 rounded-full
                                               bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
                        {t}
                      </span>
                    ))}
                    {skill.tags.length > 3 && (
                      <span className="text-[10px] text-gray-400">+{skill.tags.length - 3}</span>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-3 text-[11px] text-gray-400 dark:text-gray-500">
                  {skill.has_assets && <span>📎 assets</span>}
                  {skill.source_type && (
                    <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700">
                      {skill.source_type}
                    </span>
                  )}
                  <span className="ml-auto">
                    {new Date(skill.modified_at * 1000).toLocaleDateString()}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
