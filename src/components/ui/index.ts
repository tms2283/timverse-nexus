// One-import convenience for all UI primitives.
// Usage in routes/components: `import { Button, Card, Input, ... } from "../components/ui";`

export { Button } from "./Button";
export type { ButtonVariant, ButtonSize } from "./Button";
export { Input } from "./Input";
export { Card } from "./Card";
export { Badge } from "./Badge";
export { EmptyState } from "./EmptyState";
export {
  Skeleton,
  SkeletonBox,
  SkeletonCard,
  SkeletonRow,
  SkeletonText,
} from "./Skeleton";
export {
  DialogHost,
  confirm,
  prompt,
  type ConfirmOptions,
  type PromptOptions,
} from "./Dialog";
