import { Monitor, Moon, Sun } from "lucide-react";

import { useTheme } from "@/components/theme/use-theme";
import type { Theme } from "@/components/theme/theme-context";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ThemeToggleProps = {
  className?: string;
};

const NEXT_THEME: Record<Theme, Theme> = {
  light: "dark",
  dark: "system",
  system: "light",
};

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme();

  const cycleTheme = () => {
    setTheme(NEXT_THEME[theme]);
  };

  const currentLabel =
    theme === "light" ? "Light" : theme === "dark" ? "Dark" : "System";

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={cycleTheme}
      title={`Theme: ${currentLabel}. Click to change.`}
      className={cn(
        "relative h-9 w-9 rounded-full border-sidebar-border bg-transparent sm:h-10 sm:w-10",
        className,
      )}
    >
      <Sun
        aria-hidden="true"
        className={cn(
          "h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all duration-200",
          (theme === "dark" || theme === "system") &&
            "-rotate-90 scale-0",
        )}
      />
      <Moon
        aria-hidden="true"
        className={cn(
          "absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all duration-200",
          theme === "dark" && "rotate-0 scale-100",
        )}
      />
      <Monitor
        aria-hidden="true"
        className={cn(
          "absolute h-[1.2rem] w-[1.2rem] rotate-0 scale-0 transition-all duration-200",
          theme === "system" && "scale-100",
        )}
      />
      <span className="sr-only">
        Toggle theme (current: {currentLabel}; Light, Dark, System)
      </span>
    </Button>
  );
}

ThemeToggle.displayName = "ThemeToggle";
