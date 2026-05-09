import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShoppingBag, Loader2, Package, Download } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { useAppStore } from "../store";
import { fetchMarketplace, fetchSkillPreview, downloadSkill } from "../lib/invoke";
import type { MarketplaceSkill } from "../types";
import { showToast } from "../components/Toast";

export default function Marketplace() {
  const navigate = useNavigate();
  const config = useAppStore((s) => s.config);
  const refreshLibrary = useAppStore((s) => s.refreshLibrary);

  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [skills, setSkills] = useState<MarketplaceSkill[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedSkill, setSelectedSkill] = useState<MarketplaceSkill | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const sources = (config?.marketplace_sources ?? []).filter((s) => s.enabled);

  const selectSource = async (id: string) => {
    setActiveSourceId(id);
    setSelectedSkill(null);
    setPreview(null);
    setSkills([]);
    setListError(null);
    setLoadingList(true);
    try {
      const list = await fetchMarketplace(id);
      setSkills(list);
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
      setPreview(`*Preview unavailable: ${err}*`);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDownload = async () => {
    if (!selectedSkill || !activeSourceId) return;
    setDownloading(true);
    try {
      const dest = await downloadSkill(activeSourceId, selectedSkill.path_in_repo);
      await refreshLibrary();
      showToast(`Added "${selectedSkill.name}" to library`, "success");
      const install = confirm("Install to all detected IDEs now?");
      if (install) {
        navigate("/matrix");
      }
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <ShoppingBag size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold">Marketplace</h2>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Sources panel */}
        <div className="w-44 flex-shrink-0 border-r border-gray-200 dark:border-gray-700 overflow-y-auto">
          <div className="px-3 py-3">
            <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">
              Sources
            </p>
            {sources.length === 0 ? (
              <p className="text-xs text-gray-400 mt-2">No sources enabled.<br />Add them in Settings.</p>
            ) : (
              sources.map((source) => (
                <button
                  key={source.id}
                  onClick={() => selectSource(source.id)}
                  className={[
                    "w-full text-left px-2 py-2 text-sm rounded-md transition-colors",
                    activeSourceId === source.id
                      ? "bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-medium"
                      : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50",
                  ].join(" ")}
                >
                  {source.name}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Skills list */}
        <div className="w-56 flex-shrink-0 border-r border-gray-200 dark:border-gray-700 overflow-y-auto">
          {!activeSourceId ? (
            <div className="flex items-center justify-center h-full p-6 text-center">
              <p className="text-sm text-gray-400">Select a source</p>
            </div>
          ) : loadingList ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 size={20} className="animate-spin text-gray-400" />
            </div>
          ) : listError ? (
            <div className="p-4 text-xs text-red-500">{listError}</div>
          ) : skills.length === 0 ? (
            <div className="p-4 text-xs text-gray-400">No skills found in this source.</div>
          ) : (
            <div className="py-1">
              {skills.map((skill) => (
                <button
                  key={skill.path_in_repo}
                  onClick={() => selectSkill(skill)}
                  className={[
                    "w-full text-left px-3 py-2.5 transition-colors",
                    selectedSkill?.path_in_repo === skill.path_in_repo
                      ? "bg-blue-50 dark:bg-blue-900/30"
                      : "hover:bg-gray-50 dark:hover:bg-gray-800",
                  ].join(" ")}
                >
                  <div className="flex items-center gap-2">
                    <Package size={13} className="text-gray-400 flex-shrink-0" />
                    <span className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate">
                      {skill.name}
                    </span>
                  </div>
                  {skill.has_assets && (
                    <p className="text-xs text-gray-400 ml-5 mt-0.5">includes assets</p>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Preview pane */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {!selectedSkill ? (
            <div className="flex-1 flex items-center justify-center p-12 text-center">
              <div>
                <ShoppingBag size={40} className="text-gray-300 dark:text-gray-600 mb-4 mx-auto" />
                <p className="text-gray-500 dark:text-gray-400 font-medium">Select a skill to preview</p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 px-5 py-3 border-b border-gray-200 dark:border-gray-700">
                <span className="font-semibold text-gray-900 dark:text-gray-100">{selectedSkill.name}</span>
                <div className="flex-1" />
                <button
                  onClick={handleDownload}
                  disabled={downloading}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
                             bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition-colors"
                >
                  {downloading
                    ? <Loader2 size={13} className="animate-spin" />
                    : <Download size={13} />
                  }
                  Add to Library
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                {loadingPreview ? (
                  <div className="flex items-center justify-center h-full">
                    <Loader2 size={20} className="animate-spin text-gray-400" />
                  </div>
                ) : (
                  <div className="prose dark:prose-invert prose-sm max-w-none p-5">
                    <ReactMarkdown>{preview ?? ""}</ReactMarkdown>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
