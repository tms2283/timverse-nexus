import type { ValidationStatus } from "../types";

interface Props {
  status: ValidationStatus;
  messages?: string[];
  size?: "sm" | "xs";
}

const CONFIG = {
  ok:      { dot: "bg-green-500", label: "Valid",   text: "text-green-700 dark:text-green-400" },
  warning: { dot: "bg-yellow-400", label: "Warning", text: "text-yellow-700 dark:text-yellow-400" },
  error:   { dot: "bg-red-500",   label: "Error",   text: "text-red-700 dark:text-red-400" },
};

export default function ValidationBadge({ status, messages = [], size = "sm" }: Props) {
  const c = CONFIG[status];
  const dotSize = size === "xs" ? "w-1.5 h-1.5" : "w-2 h-2";
  const textSize = size === "xs" ? "text-[10px]" : "text-xs";

  if (messages.length === 0) {
    return (
      <span className={`inline-flex items-center gap-1 ${textSize} ${c.text} font-medium`}>
        <span className={`rounded-full flex-shrink-0 ${dotSize} ${c.dot}`} />
        {c.label}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 ${textSize} ${c.text} font-medium cursor-help`}
      title={messages.join("\n")}
    >
      <span className={`rounded-full flex-shrink-0 ${dotSize} ${c.dot}`} />
      {c.label}
    </span>
  );
}
