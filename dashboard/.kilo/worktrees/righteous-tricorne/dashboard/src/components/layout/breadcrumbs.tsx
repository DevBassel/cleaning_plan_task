import { Home } from "lucide-react";
import { Link, useLocation } from "react-router";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { getNavigationItem } from "@/config/navigation";
import { cn } from "@/lib/utils";

type BreadcrumbsProps = {
  className?: string;
};

export function Breadcrumbs({ className }: BreadcrumbsProps) {
  const { pathname } = useLocation();
  const currentItem = getNavigationItem(pathname);
  const isOverview = pathname === "/";

  return (
    <Breadcrumb className={cn("min-w-0", className)}>
      <BreadcrumbList className="flex-nowrap gap-1.5 sm:gap-2">
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link
              to="/"
              aria-label="Overview"
              className="inline-flex items-center"
            >
              <Home className="size-4" aria-hidden="true" />
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        {!isOverview && currentItem ? (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="truncate">
                {currentItem.title}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </>
        ) : null}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

Breadcrumbs.displayName = "Breadcrumbs";
