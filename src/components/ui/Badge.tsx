// Badge — status pill, used for validation, install status, source type, tags.

interface Props {
  variant?: "ok" | "warn" | "error" | "disabled" | "info" | "neutral";
  size?: "sm" | "md";
  icon?: React.ReactNode;
  children: React.ReactNode;
  title?: string;
}

const VARIANTS = {
  ok:       "text-status-ok bg-green-50 dark:bg-green-900/20",
  warn:     "text-status-warn bg-amber-50 dark:bg-amber-900/20",
  error:    "text-status-error bg-red-50 dark:bg-red-900/20",
  disabled: "text-status-disabled bg-hover dark:bg-hover-dark",
  info:     "text-accent bg-blue-50 dark:bg-blue-900/30",
  neutral:  "text-text-muted bg-hover dark:text-text-muted-dark dark:bg-hover-dark",
} as const;

const SIZES = {
  sm: "text-tiny px-1.5 py-0.5 gap-1",
  md: "text-small px-2 py-0.5 gap-1.5",
} as const;

export function Badge({ variant = "neutral", size = "sm", icon, children, title }: Props) {
  return (
    <span
      title={title}
      className={`inline-flex items-center rounded-full font-medium whitespace-nowrap ${VARIANTS[variant]} ${SIZES[size]}`}
    >
      {icon}
      {children}
    </span>
  );
}
