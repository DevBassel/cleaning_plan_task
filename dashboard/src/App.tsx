import { BrowserRouter, Navigate, Route, Routes } from "react-router";

import { GuestRoute, ProtectedRoute } from "@/components/auth/protected-route";
import { Toaster } from "@/components/feedback/toaster";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { AuditLogsPage } from "@/pages/audit-logs";
import { LoginPage } from "@/pages/login";
import { NotFoundPage } from "@/pages/not-found";
import { OverviewPage } from "@/pages/overview";
import { RoomsPage } from "@/pages/rooms";
import { AuthProvider } from "@/providers/auth-provider";

import "./App.css";

function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <Routes>
            <Route element={<GuestRoute />}>
              <Route path="/login" element={<LoginPage />} />
            </Route>
            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route index element={<OverviewPage />} />
                <Route path="rooms" element={<RoomsPage />} />
                <Route path="audit-logs" element={<AuditLogsPage />} />
                <Route
                  path="proof-trail"
                  element={<Navigate to="/audit-logs" replace />}
                />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
          <Toaster />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
