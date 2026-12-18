import { AlertTriangle, RefreshCw } from "lucide-react";

import type { ApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type ErrorStateProps = {
  title: string;
  error: ApiError | null;
  onRetry: () => void;
  className?: string;
};

export function ErrorState({
  title,
  error,
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <Card className={cn("border-destructive/40", className)}>
      <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive"
        >
          <AlertTriangle className="size-5" />
        </span>
        <div className="flex max-w-md flex-col gap-1">
          <p className="font-semibold">{title}</p>
          <p role="alert" className="break-words text-sm text-muted-foreground">
            {error?.message ?? "An unexpected error occurred."}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw aria-hidden="true" />
          Retry
        </Button>
      </CardContent>
    </Card>
  );
}

ErrorState.displayName = "ErrorState";
