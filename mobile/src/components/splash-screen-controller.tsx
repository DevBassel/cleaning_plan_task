import { useEffect } from "react";
import * as SplashScreen from "expo-splash-screen";

import { useAuth } from "@/hooks/use-auth";

void SplashScreen.preventAutoHideAsync();

export function SplashScreenController() {
  const { isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading) {
      SplashScreen.hide();
    }
  }, [isLoading]);

  return null;
}
