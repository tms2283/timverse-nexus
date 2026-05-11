import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShoppingBag, Loader2, Package, Download,
  ExternalLink, Search, Globe, AlertCircle, RefreshCw,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { useAppStore } from "../store";
import { fetchMarketplace, fetchSkillPreview, downloadSkill, openInAppBrowser, searchMarketplace } from "../lib/invoke";
import type { MarketplaceSkill, MarketplaceSourceConfig } from "../types";
import { Button, Input, EmptyState, confirm as askConfirm } from "../components/ui";
import { showToast } from "../components/Toast";
import { tauriErr } from "../lib/tauriErr";

// ─── Source metadata ──────────────────────────────────────────────────────────

const SOURCE_META: Record<string, { badge: string; desc: string; badgeCls: string; webLabel?: string }> = {
  skillsmp: {
    badge: "API",
    desc: "1.2M+ skills, searchable by keyword and sorted by GitHub stars.",
    badgeCls: "text-accent bg-blue-50 dark:bg-blue-900/20",
  },
  "anthropic-public": {
    badge: "GitHub",
    desc: "Official Anthropic public skills repository.",
    badgeCls: "text-status-ok bg-green-50 dark:bg-green-900/20",
  },
  "skillmarket-live": {
    badge: "Web",
    desc: "Large community marketplace. Browse in-app, then paste a GitHub URL in the Library to install.",
    badgeCls: "text-status-warn bg-amber-50 dark:bg-amber-900/20",
    webLabel: "Browse SkillMarket.live",
  },
  claudemarketplaces: {
    badge: "Web",
    desc: "Directory of Claude plugins, skills, and MCP servers.",
    badgeCls: "text-status-warn bg-amber-50 dark:bg-amber-900/20",
    webLabel: "Browse ClaudeMarketplaces.com",
  },
  skillgate: {
    badge: "Web",
    desc: "AI agent security gateway with skills discovery.",
    badgeCls: "text-status-warn bg-amber-50 dark:bg-amber-900/20",
    webLabel: "Browse Skillgate",
  },
  skillssh: {
    badge: "Web",
    desc: "Community skills site.",
    badgeCls: "text-status-warn bg-amber-50 dark:bg-amber-900/20",
    webLabel: "Browse skills.sh",
  },
};

function getSourceMeta(src: MarketplaceSourceConfig) {
  return SOURCE_META[src.id] ?? {
    badge: src.type,
    desc: "",
    badgeCls: "text-text-muted bg-hover dark:bg-hover-dark",
  };
}

/** Web-type sources open in an in-app browser window rather than listing skills */
function isWebType(src: MarketplaceSourceConfig | undefined): boolean {
  // "web" is the current type; "skillssh" is the old type still in persisted configs
  return src?.type === "web" || src?.type === "skillssh";
}

/** Known browse URLs for sources that may have a null browse_url in old persisted configs */
const FALLBACK_URLS: Record<string, string> = {
  "skillmarket-live":   "https://skillmarket.live",
  "claudemarketplaces": "https://claudemarketplaces.com",
  "skillgate":          "https://skillgate.io",
  "skillssh":           "https://skills.sh",
};

function getBrowseUrl(src: MarketplaceSourceConfig): string | null {
  return src.browse_url ?? FALLBACK_URLS[src.id] ?? null;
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

  const searchInputRef = useRef<HTMLInputElement>(null);
  const sources = (config?.marketplace_sources ?? []).filter((s) => s.enabled);
  const activeSource = sources.find((s) => s.id === activeSourceId);

  const loadSkills = async (id: string, q?: string) => {
    setSkills([]);
    setListError(null);
    setLoadingList(true);
    try {
      const list = q
        ? await searchMarketplace(id, q)
        : await fetchMarketplace(id);
      setSkills(list);
      if (list.length === 0 && !q) {
        setListError("No skills found. Try searching for a specific term.");
      }
    } catch (err) {
      setListError(tauriErr(err));
    } finally {
      setLoadingList(false);
    }
  };

  const selectSource = async (id: string) => {
    const src = sources.find((s) => s.id === id);
    setActiveSourceId(id);
    setSelectedSkill(null);
    setPreview(null);
    setSkills([]);
    setListError(null);
    setSearchQuery("");
    // Web sources don't call the API — they open in a browser window
    if (!isWebType(src)) {
      loadSkills(id);
    }
  };

  const handleSearch = () => {
    if (!activeSourceId || !searchQuery.trim()) return;
    setSelectedSkill(null);
    setPreview(null);
    loadSkills(activeSourceId, searchQuery.trim());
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

  const handleOpenInApp = async (src: MarketplaceSourceConfig) => {
    const url = getBrowseUrl(src);
    if (!url) {
      showToast("No URL configured for this source", "error");
      return;
    }
    try {
      await openInAppBrowser(url, src.name);
    } catch (err) {
      showToast(tauriErr(err), "error");
    }
  };

  const meta = activeSource ? getSourceMeta(activeSource) : null;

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
                No sources. Add them in Settings.
              </p>
            ) : sources.map((source) => {
              const m = getSourceMeta(source);
              return (
                <button
                  key={source.id}
                  onClick={() => selectSource(source.id)}
                  className={[
                    "w-full text-left px-2 py-2 rounded-md transition-colors duration-150 cursor-pointer mb-0.5",
                    activeSourceId === source.id
                      ? "bg-active dark:bg-active-dark"
                      : "hover:bg-hover dark:hover:bg-hover-dark",
                  ].join(" ")}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-body font-medium text-text-body dark:text-text-body-dark truncate flex-1">
                      {source.name}
                    </span>
                    <span className={`text-tiny px-1 py-px rounded font-medium flex-shrink-0 ${m.badgeCls}`}>
                      {m.badge}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Skill list ── */}
        <div className="w-56 flex-shrink-0 border-r border-border-subtle dark:border-border-subtle-dark flex flex-col overflow-hidden">
          {/* Search for API sources */}
          {activeSourceId && !isWebType(activeSource) && (
            <div className="p-2 border-b border-border-subtle dark:border-border-subtle-dark flex gap-1">
              <Input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                leftIcon={<Search size={12} />}
                placeholder="Search skills…"
                clearable
                onClear={() => { setSearchQuery(""); loadSkills(activeSourceId); }}
                size="sm"
                data-search-input="true"
              />
              <button
                onClick={handleSearch}
                disabled={!searchQuery.trim() || loadingList}
                className="flex-shrink-0 p-1.5 rounded-md border border-border-default dark:border-border-default-dark text-text-faint dark:text-text-faint-dark hover:text-text-body dark:hover:text-text-body-dark hover:bg-hover dark:hover:bg-hover-dark cursor-pointer disabled:opacity-40 transition-colors"
                title="Search"
              >
                <Search size={12} />
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto">
            {!activeSourceId ? (
              <div className="flex items-center justify-center h-full p-4">
                <p className="text-small text-text-muted dark:text-text-muted-dark text-center">
                  Select a source
                </p>
              </div>

            ) : isWebType(activeSource) ? (
              <div className="flex flex-col items-center justify-center h-full p-4 text-center gap-3">
                <Globe size={28} className="text-text-faint dark:text-text-faint-dark" />
                <p className="text-small text-text-muted dark:text-text-muted-dark leading-relaxed">
                  {meta?.desc}
                </p>
                {activeSource?.browse_url || FALLBACK_URLS[activeSource?.id ?? ""] ? (
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<ExternalLink size={12} />}
                    onClick={() => handleOpenInApp(activeSource!)}
                  >
                    {meta?.webLabel ?? `Open ${activeSource!.name}`}
                  </Button>
                ) : null}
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
                <Button variant="secondary" size="sm"
                  leftIcon={<RefreshCw size={12} />}
                  onClick={() => loadSkills(activeSourceId)}>
                  Retry
                </Button>
              </div>

            ) : skills.length === 0 ? (
              <div className="p-4 text-small text-text-muted dark:text-text-muted-dark">
                No skills found. Try a different search term.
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
                      <p className="text-small text-text-muted dark:text-text-muted-dark ml-5 mt-0.5 line-clamp-1">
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
            <EmptyState
              icon={ShoppingBag}
              title="Select a source to browse skills"
              description="SkillsMP and Anthropic Public list skills directly. Web sources open in an in-app browser window."
            />

          ) : isWebType(activeSource) ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center gap-4">
              <Globe size={40} className="text-text-faint dark:text-text-faint-dark" />
              <div>
                <p className="text-h2 text-text-strong dark:text-text-strong-dark mb-2">
                  {activeSource?.name}
                </p>
                <p className="text-body text-text-muted dark:text-text-muted-dark max-w-sm leading-relaxed">
                  {meta?.desc}
                </p>
                <p className="text-small text-text-muted dark:text-text-muted-dark max-w-sm leading-relaxed mt-2">
                  When you find a skill you want, copy its GitHub URL and paste it into the{" "}
                  <button onClick={() => navigate("/library")} className="text-accent hover:underline cursor-pointer">
                    Library
                  </button>{" "}
                  search bar to install it directly.
                </p>
              </div>
              {getBrowseUrl(activeSource!) && (
                <Button
                  variant="primary"
                  leftIcon={<ExternalLink size={14} />}
                  onClick={() => handleOpenInApp(activeSource!)}
                >
                  {meta?.webLabel ?? `Open ${activeSource.name}`}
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
                    onClick={() => openInAppBrowser(selectedSkill.path_in_repo, selectedSkill.name).catch(() => {})}
                    className="text-text-faint dark:text-text-faint-dark hover:text-accent cursor-pointer"
                    title="Open on GitHub (in-app)"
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

          {/* Footer description */}
          {activeSourceId && activeSource && !isWebType(activeSource) && (
            <div className="px-5 py-2 border-t border-border-subtle dark:border-border-subtle-dark">
              <p className="text-small text-text-faint dark:text-text-faint-dark">
                {meta?.desc}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
