import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import type { ConflictInfo } from "../types";

interface Props {
  conflict: ConflictInfo;
  onReplace: () => void;
  onKeep: () => void;
  onRename: (newName: string) => void;
}

export default function ConflictModal({ conflict, onReplace, onKeep, onRename }: Props) {
  const [newName, setNewName] = useState("");
  const [mode, setMode] = useState<"choose" | "rename">("choose");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 p-6 w-full max-w-md mx-4">
        <div className="flex items-start gap-3 mb-4">
          <AlertTriangle size={20} className="text-yellow-500 flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold text-gray-900 dark:text-gray-100">Install conflict</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              <span className="font-medium text-gray-700 dark:text-gray-300">{conflict.existing_owner}</span>
              {" "}is already installed at that path.
            </p>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 font-mono break-all">
              {conflict.conflict_path}
            </p>
          </div>
        </div>

        {mode === "choose" ? (
          <div className="space-y-2">
            <button
              onClick={onReplace}
              className="w-full px-4 py-2 text-sm text-left rounded-md border border-gray-200 dark:border-gray-600
                         hover:bg-red-50 dark:hover:bg-red-900/20 hover:border-red-300 dark:hover:border-red-700
                         text-gray-700 dark:text-gray-300 transition-colors"
            >
              <span className="font-medium text-red-600 dark:text-red-400">Replace</span>
              <span className="text-gray-400 dark:text-gray-500 ml-2">— overwrite with incoming skill</span>
            </button>
            <button
              onClick={onKeep}
              className="w-full px-4 py-2 text-sm text-left rounded-md border border-gray-200 dark:border-gray-600
                         hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition-colors"
            >
              <span className="font-medium">Keep existing</span>
              <span className="text-gray-400 dark:text-gray-500 ml-2">— skip this IDE</span>
            </button>
            <button
              onClick={() => setMode("rename")}
              className="w-full px-4 py-2 text-sm text-left rounded-md border border-gray-200 dark:border-gray-600
                         hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition-colors"
            >
              <span className="font-medium">Rename incoming</span>
              <span className="text-gray-400 dark:text-gray-500 ml-2">— install under a different name</span>
            </button>
          </div>
        ) : (
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              New folder name
            </label>
            <input
              autoFocus
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && newName.trim() && onRename(newName.trim())}
              placeholder={`${conflict.skill_name}-v2`}
              className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-md
                         bg-white dark:bg-gray-900 font-mono"
            />
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => newName.trim() && onRename(newName.trim())}
                disabled={!newName.trim()}
                className="flex-1 px-4 py-2 text-sm font-medium rounded-md bg-blue-600 hover:bg-blue-700
                           text-white disabled:opacity-40 transition-colors"
              >
                Install as "{newName || "…"}"
              </button>
              <button
                onClick={() => setMode("choose")}
                className="px-4 py-2 text-sm rounded-md border border-gray-200 dark:border-gray-600
                           text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                Back
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
