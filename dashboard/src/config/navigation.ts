import type { LucideIcon } from "lucide-react";
import {
  DoorOpen,
  LayoutDashboard,
  ScrollText,
} from "lucide-react";

import type { UserRole } from "@/types/auth";

export type NavigationItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  description: string;
  roles?: UserRole[];
};

export const NAVIGATION_ITEMS: NavigationItem[] = [
  {
    title: "Overview",
    href: "/",
    icon: LayoutDashboard,
    description:
      "Monitor cleaning operations, schedule compliance, and team activity at a glance.",
  },
  {
    title: "Rooms",
    href: "/rooms",
    icon: DoorOpen,
    description:
      "Organize rooms, floors, and QR codes used for scan verification.",
  },
  {
    title: "Audit Logs",
    href: "/audit-logs",
    icon: ScrollText,
    description:
      "Audit completed cleaning scans, overdue schedules, and exportable proof reports.",
    roles: ["admin"],
  },
];

export function getNavigationItem(
  pathname: string,
): NavigationItem | undefined {
  return NAVIGATION_ITEMS.find((item) =>
    item.href === "/"
      ? pathname === "/"
      : pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
}
