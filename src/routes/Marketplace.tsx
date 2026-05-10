import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ShoppingBag, Loader2, Package, Download, ExternalLink, Search, Globe } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useAppStore } from "../store";
import { fetchMarketplace, fetchSkillPreview, downloadSkill, getSourceBrowseUrl } from "../lib/invoke";
import type { MarketplaceSkill, MarketplaceSourceConfig } from "../types";
import { Button, Input, EmptyState, confirm as askConfirm } from "../components/ui";
import { showToast } from "../components/Toast";

// ─── Source metadata (UI labels / descriptions) ──────────────────────────────

const SOURCE_META: Record<string, { badge: string; desc: string; color: string }> = {
  skillsmp: {
    badge: "API",
    desc: "1.2M+ skills. REST API with keyword search sorted by GitHub stars.",
    color: "text-accent bg-blue-50 dark:bg-blue-900/20",
  },
  github: {
    badge: "GitHub",
    desc: "Browse a GitHub repository whose root contains SKILL.md folders.",
    color: "text-status-ok bg-green-50 dark:bg-green-900/20",
  },
  "skillmarket-live": {
    badge: "Web",
    desc: "100,000+ skills. Browse in your browser, then paste the GitHub URL to install.",
    color: "text-status-warn bg-amber-50 dark:bg-amber-900/20",
  },
  claudemarketplaces: {
    badge: "Web",
    desc: "Directory of Claude plugins, skills, and MCP servers. Browse to find, import URL to install.",
    color: "text-status-warn bg-amber-50 dark:bg-amber-900/20",
  },
  skillgate: {
    badge: "Web",
    desc: "AI agent security gateway with skills discovery. Browse to find, import URL to install.",
    color: "text-status-warn bg-amber-50 dark:bg-amber-900/20",
  },
  skillssh: {
    badge: "skills.sh",
    desc: "skills.sh marketplace (API integration pending). Browse in browser for now.",
    color: "text-text-muted bg-hover dark:bg-hover-dark",
  },
};

function getSourceMeta(src: MarketplaceSourceConfig) {
  return SOURCE_META[src.id] ??
    (src.type === "web"
      ? { badge: "Web", desc: "Browse in your browser.", color: "text-status-warn bg-amber-50 dark:bg-amber-900/20" }
      : { badge: src.type, desc: "", color: "text-text-muted bg-hover dark:bg-hover-dark" });
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function Marketplace() {
  const navigate = useNavigate();
  const config = useAppStore((s) => s.config);
  const refreshLibrary = useAppStore((s) => s.refreshLibrary);

  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [skills, setSkills] = useState<MarketplaceSkill[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [isWebSource, setIsWebSource] = useState(false);
  const [webBrowseUrl, setWebBrowseUrl] = useState<string | null>(null);

  const [selectedSkill, setSelectedSkill] = useState<MarketplaceSkill | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const sources = (config?.marketplace_sources ?? []).filter((s) => s.enabled);

  const selectSource = async (id: string) => {
    setActiveSourceId(id);
    setSelectedSkill(null);
    setPreview(null);
    setSkills([]);
    setListError(null);
    setSearchQuery("");
    setIsWebSource(false);
    setWebBrowseUrl(null);
    setLoadingList(true);

    try {
      const list = await fetchMarketplace(id);
      setSkills(list);
    } catch (err) {
      const msg = String(err);
      // Web sources deliberately return an error with their description
      if (msg.includes("website") || msg.includes("browser") || msg.includes("API")) {
        setIsWebSource(true);
        // Fetch the browse_url from Rust
        const url = await getSourceBrowseUrl(id).catch(() => null);
        setWebBrowseUrl(url);
        setListError(msg);
      } else {
        setListError(msg);
      }
    } finally {
      setLoadingList(false);
    }
  };

  const handleSearch = async () => {
    if (!activeSourceId || !searchQuery.trim()) return;
    setSkills([]);
    setSelectedSkill(null);
    setPreview(null);
    setLoadingList(true);
    setListError(null);
    try {
      // For SkillsMP: pass the query via fetch_marketplace with a modified
      // source id key so the backend picks up the q param — or just re-fetch
      // the top results (simpler for V1; V2 can add search command).
      const list = await fetchMarketplace(activeSourceId);
      const q = searchQuery.toLowerCase();
      setSkills(list.filter((s) =>
        s.name.toLowerCase().includes(q) ||
        (s.description ?? "").toLowerCase().includes(q)
      ));
    } catch (err) {
      setListError(String(err));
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
      setPreview(`*Preview unavailable.*\n\n${err}`);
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
      showToast(String(err), "error");
    } finally {
      setDownloading(false);
    }
  };

  const openInBrowser = async (url: string) => {
    try {
      await openUrl(url);
    } catch (err) {
      showToast(`Could not open browser: ${err}`, "error");
    }
  };

  const activeSource = sources.find((s) => s.id === activeSourceId);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-3 border-b border-border-subtle dark:border-border-subtle-dark">
        <ShoppingBag size={18} className="text-text-faint dark:text-text-faint-dark" />
        <h2 className="text-h2 text-text-strong dark:text-text-strong-dark">Marketplace</h2>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Source list */}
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
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="text-body font-medium text-text-body dark:text-text-body-dark truncate flex-1">
                      {source.name}
                    </span>
                    <span className={`text-tiny px-1 py-px rounded ${meta.color} font-medium`}>
                      {meta.badge}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Middle: skill list or web prompt */}
        <div className="w-56 flex-shrink-0 border-r border-border-subtle dark:border-border-subtle-dark flex flex-col overflow-hidden">
          {/* Search bar (only for API sources) */}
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
              <div className="flex items-center justify-center h-full p-6 text-center">
                <p className="text-small text-text-muted dark:text-text-muted-dark">Select a source</p>
              </div>
            ) : loadingList ? (
              <div className="flex items-center justify-center h-full">
                <Loader2 size={18} className="animate-spin text-text-faint dark:text-text-faint-dark" />
              </div>
            ) : isWebSource ? (
              /* Web source — open-in-browser prompt */
              <div className="flex flex-col items-center justify-center h-full p-4 text-center gap-3">
                <Globe size={28} className="text-text-faint dark:text-text-faint-dark" />
                <p className="text-small text-text-muted dark:text-text-muted-dark leading-relaxed">
                  {listError}
                </p>
                {webBrowseUrl && (
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<ExternalLink size={12} />}
                    onClick={() => openInBrowser(webBrowseUrl)}
                  >
                    Browse in Browser
                  </Button>
                )}
                <p className="text-tiny text-text-faint dark:text-text-faint-dark">
                  Then paste the GitHub URL in the Library search bar to install.
                </p>
              </div>
            ) : listError ? (
              <div className="p-4 text-small text-status-error">{listError}</div>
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

        {/* Preview pane */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {!activeSourceId ? (
            <EmptyState
              icon={ShoppingBag}
              title="Select a source to browse skills"
            />
          ) : !selectedSkill && !isWebSource ? (
            <div className="flex-1 flex items-center justify-center p-12 text-center">
              {loadingList ? null : (
                <p className="text-small text-text-muted dark:text-text-muted-dark">
                  {skills.length > 0 ? "Select a skill to preview" : ""}
                </p>
              )}
            </div>
          ) : selectedSkill ? (
            <>
              <div className="flex items-center gap-3 px-5 py-3 border-b border-border-subtle dark:border-border-subtle-dark">
                <span className="text-h3 text-text-strong dark:text-text-strong-dark flex-1 truncate">
                  {selectedSkill.name}
                </span>
                {/* If it's a GitHub URL in path_in_repo, show a link */}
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
          ) : null}

          {/* Source description footer */}
          {activeSourceId && activeSource && (
            <div className="px-5 py-2 border-t border-border-subtle dark:border-border-subtle-dark">
              <p className="text-small text-text-faint dark:text-text-faint-dark">
                {getSourceMeta(activeSource).desc}
                {activeSource.browse_url && (
                  <>
                    {" "}
                    <button
                      onClick={() => openInBrowser(activeSource.browse_url!)}
                      className="text-accent hover:underline cursor-pointer"
                    >
                      Open website
                    </button>
                  </>
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
