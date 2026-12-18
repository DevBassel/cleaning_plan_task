import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import {
  authApi,
  type ForgotPasswordResponse,
  type LoginPayload,
  type RegisterPayload,
} from "@/api/auth.api";
import { setUnauthorizedHandler, toApiError } from "@/api/client";
import { tokenStorage } from "@/api/storage";
import { translateNow } from "@/i18n";
import {
  AuthContext,
  type AuthContextValue,
  type RegisterResult,
} from "@/providers/auth-context";
import type { AuthUser } from "@/types/auth";

const isStaffUser = (user: AuthUser | null): user is AuthUser =>
  user !== null && user.role === "staff";

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });

    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const hydrateAndVerify = async () => {
      try {
        const token = await tokenStorage.getAccessToken();
        if (!token) {
          if (!cancelled) setUser(null);
          return;
        }

        const cachedUser = await tokenStorage.getUser();
        if (cancelled) return;

        if (cachedUser && !isStaffUser(cachedUser)) {
          await tokenStorage.clear();
          if (!cancelled) setUser(null);
          return;
        }

        if (cachedUser) {
          setUser(cachedUser);
        }

        const { user: freshUser } = await authApi.me();
        if (cancelled) return;

        if (!isStaffUser(freshUser)) {
          await tokenStorage.clear();
          setUser(null);
          return;
        }

        await tokenStorage.setUser(freshUser);
        setUser(freshUser);
      } catch (error) {
        if (cancelled) return;
        const apiError = toApiError(error);

        if (apiError.statusCode === 401 || apiError.statusCode === 403) {
          await tokenStorage.clear();
          setUser(null);
        } else {
          // Transient network/server failure: keep cached staff user if present.
          const cachedUser = await tokenStorage.getUser();
          if (cancelled) return;

          if (cachedUser && !isStaffUser(cachedUser)) {
            await tokenStorage.clear();
            setUser(null);
          } else {
            setUser(cachedUser);
          }
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void hydrateAndVerify();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<AuthUser> => {
    const { session, user: authUser } = await authApi.login(payload);
    if (!isStaffUser(authUser)) {
      await tokenStorage.clear();
      setUser(null);
      throw new Error(translateNow("auth.staffOnly"));
    }

    await tokenStorage.setSession(session.accessToken, authUser);
    setUser(authUser);
    return authUser;
  }, []);

  const register = useCallback(
    async (payload: RegisterPayload): Promise<RegisterResult> => {
      const { user: createdUser } = await authApi.register(payload);

      try {
        const signedInUser = await login({
          email: payload.email,
          password: payload.password,
        });
        return { user: signedInUser, signedIn: true };
      } catch {
        return { user: createdUser, signedIn: false };
      }
    },
    [login],
  );

  const forgotPassword = useCallback(
    async (email: string): Promise<ForgotPasswordResponse> =>
      authApi.forgotPassword(email.trim().toLowerCase()),
    [],
  );

  const logout = useCallback(async (): Promise<void> => {
    await tokenStorage.clear();
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      register,
      forgotPassword,
      logout,
    }),
    [user, isLoading, login, register, forgotPassword, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
