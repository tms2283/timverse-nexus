// EmptyState — single pattern for all "no items" screens.
//
// Usage:
//   <EmptyState
//     icon={BookOpen}
//     title="Your library is empty"
//     description="Add skills from the Marketplace or create one."
//     action={{ label: "New skill", onClick: handleNewSkill }}
//   />

import type { LucideIcon } from "lucide-react";
import { Button } from "./Button";

interface Props {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}

export function EmptyState({ icon: Icon, title, description, action }: Props) {
  return (
    <div className="flex flex-col items-center justify-center p-12 text-center">
      <Icon size={36} className="text-text-faint dark:text-text-faint-dark mb-3" />
      <p className="text-body font-medium text-text-strong dark:text-text-strong-dark mb-1">{title}</p>
      {description && (
        <p className="text-small text-text-muted dark:text-text-muted-dark max-w-xs mb-4">
          {description}
        </p>
      )}
      {action && (
        <Button variant="primary" size="sm" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
