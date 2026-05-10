import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Plus } from "lucide-react";
import { useAppStore } from "../store";
import { writeSkill, importFromUrl } from "../lib/invoke";
import { tauriErr } from "../lib/tauriErr";
import { Button, Input, Card, Badge, SkeletonCard, EmptyState } from "../components/ui";
import { tauriErr } from "../lib/tauriErr";
import ValidationBadge from "../components/ValidationBadge";
import { showToast } from "../components/Toast";
import { prompt as askPrompt } from "../components/ui";
import { tauriErr } from "../lib/tauriErr";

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

  useEffect(() => {
    if (config) {
      setLoading(true);
      refreshLibrary().finally(() => setLoading(false));
    }
  }, [config?.settings.library_path]);

  const isUrl = query.startsWith("https://") || query.startsWith("http://");

  const allTags = useMemo(() => {
    const set = new Set<string>();
    librarySkills.forEach((s) => s.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [librarySkills]);

  const filtered = useMemo(() => {
    let skills = librarySkills;
    if (scenarioSkills !== null) skills = skills.filter((s) => scenarioSkills.includes(s.name));
    if (query && !isUrl) {
      const q = query.toLowerCase();
      skills = skills.filter((s) => s.name.toLowerCase().includes(q));
    }
    if (activeTag) skills = skills.filter((s) => s.tags.includes(activeTag));
    return skills;
  }, [librarySkills, scenarioSkills, query, activeTag, isUrl]);

  const handleImportUrl = async () => {
    if (!isUrl || !query.trim()) return;
    setImporting(true);
    try {
      const dest = await importFromUrl(query.trim());
      showToast(`Imported skill`, "success");
      setQuery("");
      await refreshLibrary();
      navigate(`/library/${encodeURIComponent(dest)}`);
    } catch (err) {
      showToast(tauriErr(err), "error");
    } finally {
      setImporting(false);
    }
  };

  const handleNewSkill = async () => {
    const name = await askPrompt({
      title: "New skill",
      label: "Name (becomes the folder name)",
      placeholder: "e.g. code-reviewer",
      validator: (v) => (!v.trim() ? "Required" : null),
    });
    if (!name) return;
    const slug = name.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    if (!slug) { showToast("Invalid skill name", "error"); return; }

    const skillPath = `${config!.settings.library_path}/${slug}`;
    const blank = `---\nname: ${slug}\ndescription: ""\ntags: []\n---\n\n# ${name.trim()}\n\n> Describe what this skill does and when to use it.\n`;
    try {
      await writeSkill(skillPath, blank);
      await refreshLibrary();
      navigate(`/library/${encodeURIComponent(skillPath)}`);
    } catch (err) {
      showToast(tauriErr(err), "error");
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-6 py-3 border-b border-border-subtle dark:border-border-subtle-dark">
        <BookOpen size={18} className="text-text-faint dark:text-text-faint-dark" />
        <h2 className="text-h2 text-text-strong dark:text-text-strong-dark">Library</h2>
        {activeScenario !== "All Skills" && (
          <Badge variant="info">{activeScenario}</Badge>
        )}
        <div className="flex-1" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && isUrl && handleImportUrl()}
          leftIcon={<span className="text-[11px] opacity-60">⌕</span>}
          placeholder="Search or paste GitHub URL…"
          clearable
          onClear={() => setQuery("")}
          className="w-72"
          data-search-input="true"
        />
        {isUrl ? (
          <Button variant="primary" size="sm" loading={importing} onClick={handleImportUrl}>
            Import URL
          </Button>
        ) : (
          <Button variant="primary" size="sm" leftIcon={<Plus size={13} />} onClick={handleNewSkill}>
            New Skill
          </Button>
        )}
      </div>

      {/* Tag chips */}
      {allTags.length > 0 && (
        <div className="flex items-center gap-1.5 px-6 py-2 border-b border-border-subtle dark:border-border-subtle-dark overflow-x-auto">
          {allTags.map((tag) => (
            <button
              key={tag}
              onClick={() => setActiveTag(activeTag === tag ? null : tag)}
              className={[
                "px-2 py-0.5 rounded-full text-tiny font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer",
                activeTag === tag
                  ? "bg-accent text-white"
                  : "bg-hover dark:bg-hover-dark text-text-muted dark:text-text-muted-dark hover:bg-border-subtle dark:hover:bg-border-subtle-dark",
              ].join(" ")}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 p-6">
          {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : filtered.length === 0 ? (
        librarySkills.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Your library is empty"
            description="Add skills from the Marketplace, paste a GitHub URL above, or create one from scratch."
            action={{ label: "New Skill", onClick: handleNewSkill }}
          />
        ) : (
          <EmptyState
            icon={BookOpen}
            title="No skills match your filters"
          />
        )
      ) : (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filtered.map((skill) => (
              <Card
                key={skill.path}
                interactive
                onClick={() => navigate(`/library/${encodeURIComponent(skill.path)}`)}
                className="p-3"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-body font-medium text-text-strong dark:text-text-strong-dark truncate flex-1">
                    {skill.name}
                  </span>
                  <ValidationBadge status={skill.validation_status} messages={skill.validation_messages} size="xs" />
                </div>
                {skill.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {skill.tags.slice(0, 3).map((t) => (
                      <Badge key={t} variant="neutral">{t}</Badge>
                    ))}
                    {skill.tags.length > 3 && (
                      <span className="text-tiny text-text-faint dark:text-text-faint-dark">+{skill.tags.length - 3}</span>
                    )}
                  </div>
                )}
                <div className="flex items-center gap-3 text-tiny text-text-faint dark:text-text-faint-dark">
                  {skill.has_assets && <span>assets</span>}
                  {skill.source_type && <Badge variant="neutral">{skill.source_type}</Badge>}
                  <span className="ml-auto tabular-nums">
                    {new Date(skill.modified_at * 1000).toLocaleDateString()}
                  </span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
