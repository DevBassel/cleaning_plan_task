export type ColorScheme = "light" | "dark";

export type ThemeMode = ColorScheme | "system";

export type ThemeColors = {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover: string;
  popoverForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  successBorder: string;
  warning: string;
  warningForeground: string;
  warningSurface: string;
  warningBorder: string;
  destructive: string;
  destructiveForeground: string;
  destructiveSurface: string;
  destructiveBorder: string;
  border: string;
  input: string;
  ring: string;
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
  chart5: string;
};

/**
 * Mirrors the light and dark (Midnight Navy / Neon Mint) palettes
 * defined in `dashboard/src/App.css`.
 */
export const colors: Record<ColorScheme, ThemeColors> = {
  light: {
    background: "#f4f5f7",
    foreground: "#121b2a",
    card: "#ffffff",
    cardForeground: "#121b2a",
    popover: "#ffffff",
    popoverForeground: "#121b2a",
    primary: "#3dff8b",
    primaryForeground: "#071b13",
    secondary: "#e9edf1",
    secondaryForeground: "#263449",
    muted: "#edf0f3",
    mutedForeground: "#647084",
    accent: "#d9ffe8",
    accentForeground: "#08783d",
    successBorder: "rgba(32, 217, 111, 0.35)",
    warning: "#d97706",
    warningForeground: "#92400e",
    warningSurface: "rgba(245, 158, 11, 0.14)",
    warningBorder: "rgba(217, 119, 6, 0.35)",
    destructive: "#e5484d",
    destructiveForeground: "#ffffff",
    destructiveSurface: "rgba(229, 72, 77, 0.10)",
    destructiveBorder: "rgba(229, 72, 77, 0.40)",
    border: "#dfe3e8",
    input: "#dfe3e8",
    ring: "#20d96f",
    chart1: "#20d96f",
    chart2: "#14b8a6",
    chart3: "#3b82f6",
    chart4: "#f5b942",
    chart5: "#f07857",
  },
  dark: {
    background: "#0b1220",
    foreground: "#f8fafc",
    card: "#121b2a",
    cardForeground: "#f8fafc",
    popover: "#182335",
    popoverForeground: "#f8fafc",
    primary: "#3dff8b",
    primaryForeground: "#071b13",
    secondary: "#1e293b",
    secondaryForeground: "#e2e8f0",
    muted: "#1e293b",
    mutedForeground: "#9aa3b2",
    accent: "#193d30",
    accentForeground: "#65ffa5",
    successBorder: "rgba(61, 255, 139, 0.30)",
    warning: "#fbbf24",
    warningForeground: "#fcd34d",
    warningSurface: "rgba(251, 191, 36, 0.14)",
    warningBorder: "rgba(251, 191, 36, 0.35)",
    destructive: "#f05252",
    destructiveForeground: "#ffffff",
    destructiveSurface: "rgba(240, 82, 82, 0.12)",
    destructiveBorder: "rgba(240, 82, 82, 0.40)",
    border: "#263449",
    input: "#263449",
    ring: "#3dff8b",
    chart1: "#3dff8b",
    chart2: "#2dd4bf",
    chart3: "#60a5fa",
    chart4: "#fbbf24",
    chart5: "#fb876b",
  },
};

export const radius = {
  sm: 8,
  md: 10,
  lg: 12,
  xl: 16,
  full: 9999,
} as const;
