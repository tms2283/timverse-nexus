// Card — clickable or static container.
// Use as <Card onClick={...}> for interactive cards (Library skills, Marketplace).
// Use <Card.Static> for read-only panels.

interface Props extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  selected?: boolean;
}

const BASE =
  "rounded-lg border bg-surface dark:bg-surface-dark " +
  "border-border-subtle dark:border-border-subtle-dark";

const INTERACTIVE =
  "cursor-pointer transition-colors duration-150 " +
  "hover:bg-hover hover:border-border-default " +
  "dark:hover:bg-hover-dark dark:hover:border-border-default-dark " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2";

const SELECTED = "border-accent bg-active dark:bg-active-dark";

export function Card({ interactive, selected, className = "", children, ...rest }: Props) {
  const cls = [
    BASE,
    interactive && INTERACTIVE,
    selected && SELECTED,
    className,
  ].filter(Boolean).join(" ");

  if (interactive) {
    // Render as button for proper a11y / focus when interactive
    return (
      <button {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)} className={`${cls} text-left w-full`}>
        {children}
      </button>
    );
  }

  return (
    <div {...rest} className={cls}>
      {children}
    </div>
  );
}
