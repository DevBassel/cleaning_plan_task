import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

type LoadingStateProps = {
  label?: string;
  className?: string;
};

export function LoadingState({
  label = "Loading...",
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-card/50 px-6 py-12 text-center",
        className,
      )}
    >
      <Loader2
        aria-hidden="true"
        className="size-6 animate-spin text-muted-foreground"
      />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

LoadingState.displayName = "LoadingState";
