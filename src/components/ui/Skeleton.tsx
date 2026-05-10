// Skeleton — loading placeholders. Matches Card shape so grids don't jump on load.

export function SkeletonBox({ className = "" }: { className?: string }) {
  return (
    <div className={`bg-hover dark:bg-hover-dark animate-pulse rounded ${className}`} />
  );
}

export function SkeletonText({ width = "w-full" }: { width?: string }) {
  return <div className={`h-3 bg-hover dark:bg-hover-dark animate-pulse rounded ${width}`} />;
}

export function SkeletonCard() {
  return (
    <div className="p-3 rounded-lg border border-border-subtle dark:border-border-subtle-dark bg-surface dark:bg-surface-dark animate-pulse">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="h-3.5 bg-hover dark:bg-hover-dark rounded w-2/3" />
        <div className="h-3 bg-hover dark:bg-hover-dark rounded w-12" />
      </div>
      <div className="flex gap-1 mb-2">
        <div className="h-3 bg-hover dark:bg-hover-dark rounded-full w-12" />
        <div className="h-3 bg-hover dark:bg-hover-dark rounded-full w-10" />
      </div>
      <div className="h-3 bg-hover/50 dark:bg-hover-dark/50 rounded w-1/2" />
    </div>
  );
}

export function SkeletonRow({ columns = 4 }: { columns?: number }) {
  return (
    <tr className="border-b border-border-subtle dark:border-border-subtle-dark">
      <td className="px-4 py-2">
        <div className="h-4 bg-hover dark:bg-hover-dark animate-pulse rounded w-32" />
      </td>
      {Array.from({ length: columns }).map((_, i) => (
        <td key={i} className="px-3 py-2 text-center">
          <div className="w-7 h-7 mx-auto rounded-md bg-hover/60 dark:bg-hover-dark/60 animate-pulse" />
        </td>
      ))}
    </tr>
  );
}

export const Skeleton = { Box: SkeletonBox, Text: SkeletonText, Card: SkeletonCard, Row: SkeletonRow };
