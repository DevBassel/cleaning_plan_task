import type { PropsWithChildren } from "react";

import { cn } from "@/lib/utils";

type PageContainerProps = PropsWithChildren<{
  className?: string;
}>;

export function PageContainer({ children, className }: PageContainerProps) {
  return (
    <div className={cn("flex w-full min-w-0 flex-1 flex-col gap-6", className)}>
      {children}
    </div>
  );
}

PageContainer.displayName = "PageContainer";
