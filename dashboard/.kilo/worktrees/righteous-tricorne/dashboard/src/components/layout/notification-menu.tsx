import { Bell } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type NotificationMenuProps = {
  className?: string;
};

export function NotificationMenu({ className }: NotificationMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Notifications"
          className={cn(
            "relative h-9 w-9 rounded-full border-sidebar-border bg-transparent sm:h-10 sm:w-10",
            className,
          )}
        >
          <Bell aria-hidden="true" className="h-[1.2rem] w-[1.2rem]" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>Notifications</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled
          className="flex-col items-start gap-1 py-4 opacity-100"
        >
          <span className="text-sm font-medium">You&apos;re all caught up</span>
          <span className="text-xs text-muted-foreground">
            Alerts and activity updates will appear here.
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

NotificationMenu.displayName = "NotificationMenu";
