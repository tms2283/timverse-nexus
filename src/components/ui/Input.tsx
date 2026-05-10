// Input — text input with consistent styling.
// Optional leftIcon + clearable + invalid state.

import { forwardRef } from "react";
import { X } from "lucide-react";

interface Props extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: "sm" | "md";
  leftIcon?: React.ReactNode;
  clearable?: boolean;
  onClear?: () => void;
  invalid?: boolean;
}

const SIZES = {
  sm: "h-7 text-small",
  md: "h-8 text-body",
} as const;

const BASE =
  "w-full rounded-md " +
  "bg-surface text-text-body placeholder:text-text-faint " +
  "dark:bg-surface-dark dark:text-text-body-dark " +
  "border border-border-default dark:border-border-default-dark " +
  "transition-colors duration-150 " +
  "focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent " +
  "disabled:opacity-50 disabled:cursor-not-allowed";

export const Input = forwardRef<HTMLInputElement, Props>(function Input(
  {
    size = "md",
    leftIcon,
    clearable,
    onClear,
    invalid,
    value,
    className = "",
    ...rest
  },
  ref,
) {
  const padLeft = leftIcon ? "pl-8" : "pl-3";
  const padRight = clearable && value ? "pr-8" : "pr-3";
  const invalidCls = invalid ? "border-status-error focus:ring-status-error focus:border-status-error" : "";

  return (
    <div className="relative inline-block w-full">
      {leftIcon && (
        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-faint pointer-events-none">
          {leftIcon}
        </span>
      )}
      <input
        ref={ref}
        value={value}
        className={`${BASE} ${SIZES[size]} ${padLeft} ${padRight} ${invalidCls} ${className}`}
        {...rest}
      />
      {clearable && value && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-text-faint hover:text-text-body cursor-pointer"
        >
          <X size={12} />
        </button>
      )}
    </div>
  );
});
