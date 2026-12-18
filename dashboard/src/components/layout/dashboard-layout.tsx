import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";

import { DashboardHeader } from "@/components/layout/dashboard-header";
import { DashboardSidebar } from "@/components/layout/dashboard-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getNavigationItem } from "@/config/navigation";
import { cn } from "@/lib/utils";

export function DashboardLayout() {
  const { pathname } = useLocation();
  const currentItem = getNavigationItem(pathname);
  const pageTitle = currentItem?.title ?? "Page not found";

  useEffect(() => {
    document.title = `${pageTitle} · Cleaning Management`;
  }, [pageTitle]);

  return (
    <SidebarProvider>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to main content
      </a>
      <DashboardSidebar />
      <SidebarInset>
        <DashboardHeader />
        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            "@container/main container relative mx-auto flex w-full min-w-0 flex-1 flex-col px-3 py-4 outline-none sm:px-4 md:py-5 lg:px-6 lg:py-6",
          )}
        >
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

DashboardLayout.displayName = "DashboardLayout";
