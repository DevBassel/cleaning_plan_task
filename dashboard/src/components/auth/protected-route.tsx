import { Navigate, Outlet, useLocation } from "react-router";

import { LoadingState } from "@/components/shared/loading-state";
import { useAuth } from "@/hooks/use-auth";
import { getSafeRedirectTarget } from "@/lib/redirect";

function AuthLoadingScreen() {
  return (
    <div className="flex min-h-svh items-center justify-center px-4 py-8">
      <LoadingState label="Checking your session..." className="w-full max-w-sm" />
    </div>
  );
}

export function ProtectedRoute() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (!user || user.role !== "admin") {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  return <Outlet />;
}

export function GuestRoute() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (user && user.role === "admin") {
    return <Navigate to={getSafeRedirectTarget(location.state)} replace />;
  }

  return <Outlet />;
}

ProtectedRoute.displayName = "ProtectedRoute";
GuestRoute.displayName = "GuestRoute";
