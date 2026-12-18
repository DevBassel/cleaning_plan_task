import { useCallback, useEffect, useMemo, useState } from "react";
import type { PropsWithChildren } from "react";

import { authApi, type LoginPayload } from "@/api/auth.api";
import {
  setUnauthorizedHandler,
  tokenStorage,
  toApiError,
} from "@/api/client";
import {
  AuthContext,
  type AuthContextValue,
} from "@/providers/auth-context";
import type { AuthUser } from "@/types/auth";

export const ADMIN_ONLY_LOGIN_MESSAGE =
  "Access denied. Only administrators can sign in to this dashboard.";

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    if (!tokenStorage.getAccessToken()) return null;
    const cachedUser = tokenStorage.getUser();
    if (cachedUser && cachedUser.role !== "admin") {
      tokenStorage.clear();
      return null;
    }
    return cachedUser;
  });
  const [isLoading, setIsLoading] = useState<boolean>(
    () => Boolean(tokenStorage.getAccessToken()),
  );

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });

    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    const token = tokenStorage.getAccessToken();

    if (!token) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;

    const verifySession = async () => {
      try {
        const { user: freshUser } = await authApi.me();
        if (cancelled) return;
        if (freshUser.role !== "admin") {
          tokenStorage.clear();
          setUser(null);
          return;
        }
        tokenStorage.setUser(freshUser);
        setUser(freshUser);
      } catch (error) {
        if (cancelled) return;
        const apiError = toApiError(error);

        if (apiError.statusCode === 401 || apiError.statusCode === 403) {
          tokenStorage.clear();
          setUser(null);
        } else {
          // Transient network/server failure: keep the cached admin user if present.
          setUser((current) => {
            const candidate = current ?? tokenStorage.getUser();
            if (candidate && candidate.role !== "admin") {
              tokenStorage.clear();
              return null;
            }
            return candidate;
          });
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void verifySession();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<AuthUser> => {
    const { session, user: authUser } = await authApi.login(payload);
    if (authUser.role !== "admin") {
      tokenStorage.clear();
      setUser(null);
      throw new Error(ADMIN_ONLY_LOGIN_MESSAGE);
    }
    tokenStorage.setSession(session.accessToken, authUser);
    setUser(authUser);
    return authUser;
  }, []);

  const logout = useCallback((): void => {
    tokenStorage.clear();
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      logout,
    }),
    [user, isLoading, login, logout],
  );

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

AuthProvider.displayName = "AuthProvider";
