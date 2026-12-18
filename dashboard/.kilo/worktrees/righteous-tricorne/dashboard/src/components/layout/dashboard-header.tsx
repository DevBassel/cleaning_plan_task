import { useLocation } from "react-router";

import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { getNavigationItem } from "@/config/navigation";

export function DashboardHeader() {
  const { pathname } = useLocation();
  const currentItem = getNavigationItem(pathname);
  const pageTitle = currentItem?.title ?? "Page not found";

  return (
    <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center gap-2 border-b border-sidebar-border bg-sidebar px-2 sm:h-16 sm:gap-3 sm:px-3">
      <SidebarTrigger className="size-9 shrink-0 text-muted-foreground" />

      <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
        <Breadcrumbs className="hidden sm:block" />
        <p className="truncate text-sm font-semibold sm:text-base">
          {pageTitle}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  );
}

DashboardHeader.displayName = "DashboardHeader";
