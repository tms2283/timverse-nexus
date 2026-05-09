import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, FileText } from "lucide-react";

export default function SkillDetail() {
  const { skillPath } = useParams();
  const navigate = useNavigate();

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <button
          onClick={() => navigate(-1)}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
        >
          <ArrowLeft size={18} />
        </button>
        <FileText size={18} className="text-gray-400" />
        <h2 className="text-base font-semibold">Skill Detail</h2>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
        <p className="text-sm text-gray-500 dark:text-gray-400 font-mono break-all max-w-sm">
          {skillPath ? decodeURIComponent(skillPath) : "No skill selected"}
        </p>
        <p className="text-xs text-gray-300 dark:text-gray-600 mt-6 font-mono">Phase 2 — read_skill()</p>
      </div>
    </div>
  );
}
