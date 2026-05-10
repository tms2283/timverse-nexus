// Button — single source of truth for all button styling.
// To change every button in the app, edit this file.
//
// Usage:
//   <Button>Default (secondary, md)</Button>
//   <Button variant="primary" size="sm">Save</Button>
//   <Button variant="ghost" leftIcon={<X size={13}/>} aria-label="Close" />
//   <Button variant="danger" loading>Deleting…</Button>

import { forwardRef } from "react";
import { Loader2 } from "lucide-react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

interface Props extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "size"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-accent hover:bg-blue-700 text-white",
  secondary:
    "border border-border-default text-text-body hover:bg-hover " +
    "dark:border-border-default-dark dark:text-text-body-dark dark:hover:bg-hover-dark",
  ghost:
    "text-text-faint hover:text-text-body hover:bg-hover " +
    "dark:text-text-faint-dark dark:hover:text-text-body-dark dark:hover:bg-hover-dark",
  danger:
    "bg-status-error hover:bg-red-700 text-white",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "px-2.5 py-1 text-small h-7",
  md: "px-3 py-1.5 text-body h-8",
};

const BASE =
  "inline-flex items-center justify-center gap-1.5 rounded-md font-medium " +
  "transition-colors duration-150 cursor-pointer select-none whitespace-nowrap " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 " +
  "disabled:opacity-40 disabled:cursor-not-allowed";

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  {
    variant = "secondary",
    size = "md",
    loading = false,
    leftIcon,
    rightIcon,
    children,
    disabled,
    className = "",
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={`${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 size={13} className="animate-spin" /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
});
