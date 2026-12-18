import { Sparkles } from "lucide-react";
import { Link, useLocation } from "react-router";

import {
  Sidebar as ShadcnSidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { getNavigationItem, NAVIGATION_ITEMS } from "@/config/navigation";
import { useAuth } from "@/hooks/use-auth";
import { useSidebar } from "@/hooks/use-sidebar";
import { cn } from "@/lib/utils";

function SidebarBrand() {
  const { open, isMobile } = useSidebar();
  const showTitle = open || isMobile;

  return (
    <SidebarHeader className="h-16 shrink-0 flex-row items-center gap-2 overflow-hidden border-b border-sidebar-border px-0">
      <div
        className={cn(
          "flex h-full items-center gap-2 whitespace-nowrap",
          open ? "pl-5" : "pl-3",
        )}
      >
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"
        >
          <Sparkles className="size-4" />
        </span>
        <span
          className={cn(
            "text-sm font-bold transition-opacity duration-200",
            showTitle ? "opacity-100" : "opacity-0",
          )}
        >
          Cleaning Management
        </span>
      </div>
    </SidebarHeader>
  );
}

export function DashboardSidebar() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { isMobile, setOpenMobile } = useSidebar();
  const currentItem = getNavigationItem(pathname);
  const visibleItems = NAVIGATION_ITEMS.filter(
    (item) => !item.roles || (user ? item.roles.includes(user.role) : false),
  );

  return (
    <ShadcnSidebar className="border-none">
      <SidebarRail />
      <SidebarBrand />
      <SidebarContent className="gap-2 border-r border-sidebar-border pb-2 pt-2">
        <SidebarGroup className="p-1.5">
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleItems.map((item) => {
                const isActive = currentItem?.href === item.href;

                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.title}
                    >
                      <Link
                        to={item.href}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          if (isMobile) setOpenMobile(false);
                        }}
                      >
                        <item.icon aria-hidden="true" />
                        <span>{item.title}</span>
                        {isActive ? (
                          <span
                            aria-hidden="true"
                            className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-sidebar-primary"
                          />
                        ) : null}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-r border-sidebar-border p-3">
        <p className="truncate px-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
          v0.1 · Foundation
        </p>
      </SidebarFooter>
    </ShadcnSidebar>
  );
}

DashboardSidebar.displayName = "DashboardSidebar";
