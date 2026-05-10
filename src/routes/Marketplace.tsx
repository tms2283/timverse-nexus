import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShoppingBag, Loader2, Package, Download,
  ExternalLink, Search, Globe, AlertCircle,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useAppStore } from "../store";
import { fetchMarketplace, fetchSkillPreview, downloadSkill } from "../lib/invoke";
import type { MarketplaceSkill, MarketplaceSourceConfig } from "../types";
import { Button, Input, EmptyState, confirm as askConfirm } from "../components/ui";
import { showToast } from "../components/Toast";
import { tauriErr } from "../lib/tauriErr";

// ─── Source metadata ──────────────────────────────────────────────────────────

const SOURCE_META: Record<string, { badge: string; desc: string; badgeCls: string }> = {
  skillsmp: {
    badge: "API",
    desc: "REST API — search GitHub-hosted skills sorted by stars.",
    badgeCls: "text-accent bg-blue-50 dark:bg-blue-900/20",
  },
  "anthropic-public": {
    badge: "GitHub",
    desc: "Official Anthropic public skills repository.",
    badgeCls: "text-status-ok bg-green-50 dark:bg-green-900/20",
  },
  "skillmarket-live": {
    badge: "Web",
    desc: "Browse on the website, then paste a GitHub URL in the Library search bar to install.",
    badgeCls: "text-status-warn bg-amber-50 dark:bg-amber-900/20",
  },
  claudemarketplaces: {
    badge: "Web",
    desc: "Browse on the website, then paste a GitHub URL in the Library search bar to install.",
    badgeCls: "text-status-warn bg-amber-50 dark:bg-amber-900/20",
  },
  skillgate: {
    badge: "Web",
    desc: "Browse on the website, then paste a GitHub URL in the Library search bar to install.",
    badgeCls: "text-status-warn bg-amber-50 dark:bg-amber-900/20",
  },
  skillssh: {
    badge: "Web",
    desc: "Browse on the website, then paste a GitHub URL in the Library search bar to install.",
    badgeCls: "text-status-warn bg-amber-50 dark:bg-amber-900/20",
  },
};

function getSourceMeta(src: MarketplaceSourceConfig) {
  return SOURCE_META[src.id] ?? {
    badge: src.type,
    desc: "",
    badgeCls: "text-text-muted bg-hover dark:bg-hover-dark",
  };
}

/** Returns true for sources that should open in browser rather than list skills. */
function isWebType(src: MarketplaceSourceConfig | undefined): boolean {
  if (!src) return false;
  return src.type === "web" || src.type === "skillssh";
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function Marketplace() {
  const navigate = useNavigate();
  const config = useAppStore((s) => s.config);
  const refreshLibrary = useAppStore((s) => s.refreshLibrary);

  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [skills, setSkills] = useState<MarketplaceSkill[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedSkill, setSelectedSkill] = useState<MarketplaceSkill | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const sources = (config?.marketplace_sources ?? []).filter((s) => s.enabled);
  const activeSource = sources.find((s) => s.id === activeSourceId);

  const selectSource = async (id: string) => {
    const src = sources.find((s) => s.id === id);
    setActiveSourceId(id);
    setSelectedSkill(null);
    setPreview(null);
    setSkills([]);
    setListError(null);
    setSearchQuery("");

    // Web-type sources never make API calls — just show the open-in-browser UI
    if (isWebType(src)) return;

    setLoadingList(true);
    try {
      const list = await fetchMarketplace(id);
      setSkills(list);
    } catch (err) {
      setListError(tauriErr(err));
    } finally {
      setLoadingList(false);
    }
  };

  const handleSearch = async () => {
    if (!activeSourceId || !searchQuery.trim() || isWebType(activeSource)) return;
    setSkills([]);
    setSelectedSkill(null);
    setPreview(null);
    setLoadingList(true);
    setListError(null);
    try {
      const list = await fetchMarketplace(activeSourceId);
      const q = searchQuery.toLowerCase();
      setSkills(list.filter((s) =>
        s.name.toLowerCase().includes(q) ||
        (s.description ?? "").toLowerCase().includes(q)
      ));
    } catch (err) {
      setListError(tauriErr(err));
    } finally {
      setLoadingList(false);
    }
  };

  const selectSkill = async (skill: MarketplaceSkill) => {
    setSelectedSkill(skill);
    setPreview(null);
    setLoadingPreview(true);
    try {
      const md = await fetchSkillPreview(activeSourceId!, skill.path_in_repo);
      setPreview(md);
    } catch (err) {
      setPreview(`*Preview unavailable: ${tauriErr(err)}*`);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDownload = async () => {
    if (!selectedSkill || !activeSourceId) return;
    setDownloading(true);
    try {
      await downloadSkill(activeSourceId, selectedSkill.path_in_repo);
      await refreshLibrary();
      showToast(`Added "${selectedSkill.name}" to library`, "success");
      const go = await askConfirm({
        title: "Install to IDEs?",
        message: `Install "${selectedSkill.name}" to all detected IDEs now?`,
        confirmLabel: "Install",
        cancelLabel: "Later",
      });
      if (go) navigate("/matrix");
    } catch (err) {
      showToast(tauriErr(err), "error");
    } finally {
      setDownloading(false);
    }
  };

  const openInBrowser = async (url: string) => {
    try {
      await openUrl(url);
    } catch (err) {
      showToast(`Could not open browser: ${tauriErr(err)}`, "error");
    }
  };

  const webUrl = activeSource?.browse_url;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-3 border-b border-border-subtle dark:border-border-subtle-dark">
        <ShoppingBag size={18} className="text-text-faint dark:text-text-faint-dark" />
        <h2 className="text-h2 text-text-strong dark:text-text-strong-dark">Marketplace</h2>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* ── Source list ── */}
        <div className="w-48 flex-shrink-0 border-r border-border-subtle dark:border-border-subtle-dark overflow-y-auto">
          <div className="px-3 py-3">
            <p className="text-tiny font-semibold text-text-faint dark:text-text-faint-dark uppercase tracking-wider mb-2">
              Sources
            </p>
            {sources.length === 0 ? (
              <p className="text-small text-text-muted dark:text-text-muted-dark mt-2">
                No sources enabled. Add them in Settings.
              </p>
            ) : sources.map((source) => {
              const meta = getSourceMeta(source);
              const isActive = activeSourceId === source.id;
              return (
                <button
                  key={source.id}
                  onClick={() => selectSource(source.id)}
                  className={[
                    "w-full text-left px-2 py-2 rounded-md transition-colors duration-150 cursor-pointer mb-0.5",
                    isActive
                      ? "bg-active dark:bg-active-dark"
                      : "hover:bg-hover dark:hover:bg-hover-dark",
                  ].join(" ")}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-body font-medium text-text-body dark:text-text-body-dark truncate flex-1">
                      {source.name}
                    </span>
                    <span className={`text-tiny px-1 py-px rounded font-medium flex-shrink-0 ${meta.badgeCls}`}>
                      {meta.badge}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Middle: skill list / web prompt / error ── */}
        <div className="w-56 flex-shrink-0 border-r border-border-subtle dark:border-border-subtle-dark flex flex-col overflow-hidden">
          {/* Search (API sources only) */}
          {activeSourceId && activeSource?.type === "skillsmp" && (
            <div className="p-2 border-b border-border-subtle dark:border-border-subtle-dark">
              <Input
                ref={searchRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                leftIcon={<Search size={12} />}
                placeholder="Search…"
                clearable
                onClear={() => setSearchQuery("")}
                size="sm"
                data-search-input="true"
              />
            </div>
          )}

          <div className="flex-1 overflow-y-auto">
            {!activeSourceId ? (
              <div className="flex items-center justify-center h-full p-4">
                <p className="text-small text-text-muted dark:text-text-muted-dark text-center">Select a source</p>
              </div>

            ) : isWebType(activeSource) ? (
              /* Web source — open in browser */
              <div className="flex flex-col items-center justify-center h-full p-4 text-center gap-3">
                <Globe size={28} className="text-text-faint dark:text-text-faint-dark" />
                <p className="text-small text-text-muted dark:text-text-muted-dark leading-relaxed">
                  {getSourceMeta(activeSource!).desc}
                </p>
                {webUrl && (
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<ExternalLink size={12} />}
                    onClick={() => openInBrowser(webUrl)}
                  >
                    Open {activeSource!.name}
                  </Button>
                )}
                <p className="text-tiny text-text-faint dark:text-text-faint-dark leading-relaxed">
                  Find a skill, copy its GitHub URL, then paste it in the{" "}
                  <button
                    onClick={() => navigate("/library")}
                    className="text-accent hover:underline cursor-pointer"
                  >
                    Library
                  </button>{" "}
                  search bar.
                </p>
              </div>

            ) : loadingList ? (
              <div className="flex items-center justify-center h-full">
                <Loader2 size={18} className="animate-spin text-text-faint dark:text-text-faint-dark" />
              </div>

            ) : listError ? (
              <div className="p-4 flex flex-col gap-3">
                <div className="flex items-start gap-2 text-small text-status-error">
                  <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                  <span>{listError}</span>
                </div>
                <Button variant="secondary" size="sm" onClick={() => selectSource(activeSourceId!)}>
                  Retry
                </Button>
              </div>

            ) : skills.length === 0 ? (
              <div className="p-4 text-small text-text-muted dark:text-text-muted-dark">
                No skills found.
              </div>

            ) : (
              <div className="py-1">
                {skills.map((skill) => (
                  <button
                    key={skill.path_in_repo}
                    onClick={() => selectSkill(skill)}
                    className={[
                      "w-full text-left px-3 py-2.5 transition-colors duration-150 cursor-pointer",
                      selectedSkill?.path_in_repo === skill.path_in_repo
                        ? "bg-active dark:bg-active-dark"
                        : "hover:bg-hover dark:hover:bg-hover-dark",
                    ].join(" ")}
                  >
                    <div className="flex items-center gap-2">
                      <Package size={12} className="text-text-faint dark:text-text-faint-dark flex-shrink-0" />
                      <span className="text-body font-medium text-text-body dark:text-text-body-dark truncate">
                        {skill.name}
                      </span>
                    </div>
                    {skill.description && (
                      <p className="text-small text-text-muted dark:text-text-muted-dark ml-5 mt-0.5 truncate">
                        {skill.description}
                      </p>
                    )}
                    {skill.has_assets && (
                      <p className="text-tiny text-text-faint dark:text-text-faint-dark ml-5 mt-0.5">
                        includes assets
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── Preview pane ── */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {!activeSourceId ? (
            <EmptyState icon={ShoppingBag} title="Select a source to browse skills" />

          ) : isWebType(activeSource) ? (
            /* Web source: show a helpful description in the preview pane too */
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center gap-4">
              <Globe size={40} className="text-text-faint dark:text-text-faint-dark" />
              <div>
                <p className="text-h2 text-text-strong dark:text-text-strong-dark mb-2">
                  {activeSource?.name}
                </p>
                <p className="text-small text-text-muted dark:text-text-muted-dark max-w-sm leading-relaxed">
                  This is a web-based marketplace. Browse it in your browser to discover skills,
                  then copy a skill's GitHub URL and paste it into the Library search bar to install it directly.
                </p>
              </div>
              {webUrl && (
                <Button
                  variant="primary"
                  leftIcon={<ExternalLink size={14} />}
                  onClick={() => openInBrowser(webUrl)}
                >
                  Open {activeSource?.name} in Browser
                </Button>
              )}
            </div>

          ) : !selectedSkill ? (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-small text-text-muted dark:text-text-muted-dark">
                {skills.length > 0 ? "Select a skill to preview" : ""}
              </p>
            </div>

          ) : (
            <>
              <div className="flex items-center gap-3 px-5 py-3 border-b border-border-subtle dark:border-border-subtle-dark">
                <span className="text-h3 text-text-strong dark:text-text-strong-dark flex-1 truncate">
                  {selectedSkill.name}
                </span>
                {selectedSkill.path_in_repo.startsWith("https://") && (
                  <button
                    onClick={() => openInBrowser(selectedSkill.path_in_repo)}
                    className="text-text-faint dark:text-text-faint-dark hover:text-accent cursor-pointer"
                    title="Open on GitHub"
                  >
                    <ExternalLink size={14} />
                  </button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  loading={downloading}
                  leftIcon={<Download size={13} />}
                  onClick={handleDownload}
                >
                  Add to Library
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto">
                {loadingPreview ? (
                  <div className="flex items-center justify-center h-full">
                    <Loader2 size={18} className="animate-spin text-text-faint dark:text-text-faint-dark" />
                  </div>
                ) : (
                  <div className="prose dark:prose-invert prose-sm max-w-none p-5">
                    <ReactMarkdown>{preview ?? ""}</ReactMarkdown>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Source description footer */}
          {activeSourceId && activeSource && !isWebType(activeSource) && (
            <div className="px-5 py-2 border-t border-border-subtle dark:border-border-subtle-dark">
              <p className="text-small text-text-faint dark:text-text-faint-dark">
                {getSourceMeta(activeSource).desc}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
